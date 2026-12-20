import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  INodeProperties,
} from 'n8n-workflow';
import * as fs from 'fs';
import * as path from 'path';
import axios, { type AxiosResponse } from 'axios';
import { exec, execFile } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';
import { createFFmpegCommand } from '../../lib/ffmpeg/commands';
import { t, normalizeLocale } from '../../lib/i18n';
import type { SupportedLocale } from '../../lib/i18n';
import { validateImageUrl } from '../../lib/utils/validation';
import type { ProcessedImage, VideoMakerOptions } from '../../lib/types';

const RESOLUTION_PRESETS: Record<string, { width: number; height: number }> = {
  '480p': { width: 854, height: 480 },
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  'vertical-9-16': { width: 1080, height: 1920 },
  'square-1-1': { width: 1080, height: 1080 },
};

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/tiff',
]);

const AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/ogg',
  'audio/m4a',
]);

export class VideoMaker implements INodeType {
  description: INodeTypeDescription = {
    displayName: t('videoMaker.displayName'),
    name: 'videoMaker',
    icon: 'file:videomaker.svg',
    group: ['transform'],
    version: 1,
    description: t('videoMaker.description'),
    defaults: { name: t('videoMaker.defaults.name') },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [],
    properties: [
      {
        displayName: t('videoMaker.parameters.imagesSource.displayName'),
        name: 'imagesSource',
        type: 'options',
        description: t('videoMaker.parameters.imagesSource.description'),
        options: [
          { name: t('videoMaker.parameters.imagesSource.options.binary'), value: 'binary' },
          { name: t('videoMaker.parameters.imagesSource.options.url'), value: 'url' },
        ],
        default: 'binary',
      },
      {
        displayName: t('videoMaker.parameters.imagesBinaryProperty.displayName'),
        name: 'imagesBinaryProperty',
        type: 'string',
        description: t('videoMaker.parameters.imagesBinaryProperty.description'),
        default: 'data',
        placeholder: t('videoMaker.parameters.imagesBinaryProperty.placeholder'),
        displayOptions: { show: { imagesSource: ['binary'] } },
      },
      {
        displayName: t('videoMaker.parameters.imageUrls.displayName'),
        name: 'imageUrls',
        type: 'string',
        typeOptions: { rows: 5 },
        description: t('videoMaker.parameters.imageUrls.description'),
        default: '',
        placeholder: t('videoMaker.parameters.imageUrls.placeholder'),
        displayOptions: { show: { imagesSource: ['url'] } },
      },
      {
        displayName: t('videoMaker.parameters.audioSource.displayName'),
        name: 'audioSource',
        type: 'options',
        description: t('videoMaker.parameters.audioSource.description'),
        options: [
          { name: t('videoMaker.parameters.audioSource.options.binary'), value: 'binary' },
          { name: t('videoMaker.parameters.audioSource.options.url'), value: 'url' },
          { name: t('videoMaker.parameters.audioSource.options.none'), value: 'none' },
        ],
        default: 'url',
      },
      {
        displayName: t('videoMaker.parameters.audioBinaryProperty.displayName'),
        name: 'audioBinaryProperty',
        type: 'string',
        description: t('videoMaker.parameters.audioBinaryProperty.description'),
        default: 'data',
        placeholder: t('videoMaker.parameters.audioBinaryProperty.placeholder'),
        displayOptions: { show: { audioSource: ['binary'] } },
      },
      {
        displayName: t('videoMaker.parameters.audioUrl.displayName'),
        name: 'audioUrl',
        type: 'string',
        description: t('videoMaker.parameters.audioUrl.description'),
        default: '',
        placeholder: t('videoMaker.parameters.audioUrl.placeholder'),
        displayOptions: { show: { audioSource: ['url'] } },
      },
      {
        displayName: t('videoMaker.parameters.outputFormat.displayName'),
        name: 'outputFormat',
        type: 'options',
        description: t('videoMaker.parameters.outputFormat.description'),
        options: [
          { name: t('videoMaker.parameters.outputFormat.options.mp4-h264'), value: 'mp4-h264' },
          { name: t('videoMaker.parameters.outputFormat.options.mp4-h265'), value: 'mp4-h265' },
          { name: t('videoMaker.parameters.outputFormat.options.webm'), value: 'webm' },
        ],
        default: 'mp4-h264',
      },
      {
        displayName: t('videoMaker.parameters.resolution.displayName'),
        name: 'resolution',
        type: 'options',
        description: t('videoMaker.parameters.resolution.description'),
        options: [
          { name: t('videoMaker.parameters.resolution.options.480p'), value: '480p' },
          { name: t('videoMaker.parameters.resolution.options.720p'), value: '720p' },
          { name: t('videoMaker.parameters.resolution.options.1080p'), value: '1080p' },
          {
            name: t('videoMaker.parameters.resolution.options.vertical-9-16'),
            value: 'vertical-9-16',
          },
          { name: t('videoMaker.parameters.resolution.options.square-1-1'), value: 'square-1-1' },
          { name: t('videoMaker.parameters.resolution.options.custom'), value: 'custom' },
        ],
        default: '1080p',
      },
      {
        displayName: t('videoMaker.parameters.customWidth.displayName'),
        name: 'customWidth',
        type: 'number',
        description: t('videoMaker.parameters.customWidth.description'),
        default: 1920,
        placeholder: t('videoMaker.parameters.customWidth.placeholder'),
        displayOptions: { show: { resolution: ['custom'] } },
      },
      {
        displayName: t('videoMaker.parameters.customHeight.displayName'),
        name: 'customHeight',
        type: 'number',
        description: t('videoMaker.parameters.customHeight.description'),
        default: 1080,
        placeholder: t('videoMaker.parameters.customHeight.placeholder'),
        displayOptions: { show: { resolution: ['custom'] } },
      },
      {
        displayName: t('videoMaker.parameters.quality.displayName'),
        name: 'quality',
        type: 'options',
        description: t('videoMaker.parameters.quality.description'),
        options: [
          { name: t('videoMaker.parameters.quality.options.low'), value: 'low' },
          { name: t('videoMaker.parameters.quality.options.medium'), value: 'medium' },
          { name: t('videoMaker.parameters.quality.options.high'), value: 'high' },
          { name: t('videoMaker.parameters.quality.options.ultra'), value: 'ultra' },
        ],
        default: 'medium',
      },
      {
        displayName: t('videoMaker.parameters.fps.displayName'),
        name: 'fps',
        type: 'number',
        description: t('videoMaker.parameters.fps.description'),
        default: 30,
        placeholder: t('videoMaker.parameters.fps.placeholder'),
        typeOptions: { min: 1, max: 120 },
      },
      {
        displayName: t('videoMaker.parameters.durationMode.displayName'),
        name: 'durationMode',
        type: 'options',
        description: t('videoMaker.parameters.durationMode.description'),
        options: [
          {
            name: t('videoMaker.parameters.durationMode.options.match-audio'),
            value: 'match-audio',
          },
          {
            name: t('videoMaker.parameters.durationMode.options.per-image-total'),
            value: 'per-image-total',
          },
          { name: t('videoMaker.parameters.durationMode.options.custom'), value: 'custom' },
        ],
        default: 'match-audio',
      },
      {
        displayName: t('videoMaker.parameters.customDuration.displayName'),
        name: 'customDuration',
        type: 'number',
        description: t('videoMaker.parameters.customDuration.description'),
        default: 10,
        placeholder: t('videoMaker.parameters.customDuration.placeholder'),
        displayOptions: { show: { durationMode: ['custom'] } },
      },
      {
        displayName: t('videoMaker.parameters.defaultImageDuration.displayName'),
        name: 'defaultImageDuration',
        type: 'number',
        description: t('videoMaker.parameters.defaultImageDuration.description'),
        default: 3,
        placeholder: t('videoMaker.parameters.defaultImageDuration.placeholder'),
        typeOptions: { min: 0.1, step: 0.1 },
      },
      {
        displayName: t('videoMaker.parameters.defaultTransition.displayName'),
        name: 'defaultTransition',
        type: 'options',
        description: t('videoMaker.parameters.defaultTransition.description'),
        options: [
          { name: t('videoMaker.parameters.defaultTransition.options.none'), value: 'none' },
          { name: t('videoMaker.parameters.defaultTransition.options.fade'), value: 'fade' },
          {
            name: t('videoMaker.parameters.defaultTransition.options.slide-left'),
            value: 'slide-left',
          },
          {
            name: t('videoMaker.parameters.defaultTransition.options.slide-right'),
            value: 'slide-right',
          },
          {
            name: t('videoMaker.parameters.defaultTransition.options.slide-up'),
            value: 'slide-up',
          },
          {
            name: t('videoMaker.parameters.defaultTransition.options.slide-down'),
            value: 'slide-down',
          },
          {
            name: t('videoMaker.parameters.defaultTransition.options.dissolve'),
            value: 'dissolve',
          },
          { name: t('videoMaker.parameters.defaultTransition.options.zoom-in'), value: 'zoom-in' },
          {
            name: t('videoMaker.parameters.defaultTransition.options.zoom-out'),
            value: 'zoom-out',
          },
          {
            name: t('videoMaker.parameters.defaultTransition.options.wipe-left'),
            value: 'wipe-left',
          },
          {
            name: t('videoMaker.parameters.defaultTransition.options.wipe-right'),
            value: 'wipe-right',
          },
          { name: t('videoMaker.parameters.defaultTransition.options.wipe-up'), value: 'wipe-up' },
          {
            name: t('videoMaker.parameters.defaultTransition.options.wipe-down'),
            value: 'wipe-down',
          },
          {
            name: t('videoMaker.parameters.defaultTransition.options.rotate-clockwise'),
            value: 'rotate-clockwise',
          },
          {
            name: t('videoMaker.parameters.defaultTransition.options.rotate-counterclockwise'),
            value: 'rotate-counterclockwise',
          },
        ],
        default: 'fade',
      },
      {
        displayName: t('videoMaker.parameters.transitionDuration.displayName'),
        name: 'transitionDuration',
        type: 'number',
        description: t('videoMaker.parameters.transitionDuration.description'),
        default: 0.5,
        placeholder: t('videoMaker.parameters.transitionDuration.placeholder'),
        typeOptions: { min: 0.1, step: 0.1 },
      },
      {
        displayName: t('videoMaker.parameters.kenBurnsEnabled.displayName'),
        name: 'kenBurnsEnabled',
        type: 'boolean',
        description: t('videoMaker.parameters.kenBurnsEnabled.description'),
        default: false,
      },
      {
        displayName: t('videoMaker.parameters.kenBurnsZoom.displayName'),
        name: 'kenBurnsZoom',
        type: 'number',
        description: t('videoMaker.parameters.kenBurnsZoom.description'),
        default: 1.2,
        placeholder: t('videoMaker.parameters.kenBurnsZoom.placeholder'),
        typeOptions: { min: 1.0, max: 3.0, step: 0.1 },
        displayOptions: { show: { kenBurnsEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.kenBurnsDirection.displayName'),
        name: 'kenBurnsDirection',
        type: 'options',
        description: t('videoMaker.parameters.kenBurnsDirection.description'),
        options: [
          { name: t('videoMaker.parameters.kenBurnsDirection.options.zoom-in'), value: 'zoom-in' },
          {
            name: t('videoMaker.parameters.kenBurnsDirection.options.zoom-out'),
            value: 'zoom-out',
          },
          {
            name: t('videoMaker.parameters.kenBurnsDirection.options.pan-left'),
            value: 'pan-left',
          },
          {
            name: t('videoMaker.parameters.kenBurnsDirection.options.pan-right'),
            value: 'pan-right',
          },
          { name: t('videoMaker.parameters.kenBurnsDirection.options.pan-up'), value: 'pan-up' },
          {
            name: t('videoMaker.parameters.kenBurnsDirection.options.pan-down'),
            value: 'pan-down',
          },
        ],
        default: 'zoom-in',
        displayOptions: { show: { kenBurnsEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.watermarkEnabled.displayName'),
        name: 'watermarkEnabled',
        type: 'boolean',
        description: t('videoMaker.parameters.watermarkEnabled.description'),
        default: false,
      },
      {
        displayName: t('videoMaker.parameters.watermarkSource.displayName'),
        name: 'watermarkSource',
        type: 'options',
        description: t('videoMaker.parameters.watermarkSource.description'),
        options: [
          { name: t('videoMaker.parameters.watermarkSource.options.binary'), value: 'binary' },
          { name: t('videoMaker.parameters.watermarkSource.options.url'), value: 'url' },
        ],
        default: 'url',
        displayOptions: { show: { watermarkEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.watermarkBinaryProperty.displayName'),
        name: 'watermarkBinaryProperty',
        type: 'string',
        description: t('videoMaker.parameters.watermarkBinaryProperty.description'),
        default: 'data',
        placeholder: t('videoMaker.parameters.watermarkBinaryProperty.placeholder'),
        displayOptions: { show: { watermarkSource: ['binary'] } },
      },
      {
        displayName: t('videoMaker.parameters.watermarkUrl.displayName'),
        name: 'watermarkUrl',
        type: 'string',
        description: t('videoMaker.parameters.watermarkUrl.description'),
        default: '',
        placeholder: t('videoMaker.parameters.watermarkUrl.placeholder'),
        displayOptions: { show: { watermarkSource: ['url'] } },
      },
      {
        displayName: t('videoMaker.parameters.watermarkPosition.displayName'),
        name: 'watermarkPosition',
        type: 'options',
        description: t('videoMaker.parameters.watermarkPosition.description'),
        options: [
          {
            name: t('videoMaker.parameters.watermarkPosition.options.top-left'),
            value: 'top-left',
          },
          {
            name: t('videoMaker.parameters.watermarkPosition.options.top-center'),
            value: 'top-center',
          },
          {
            name: t('videoMaker.parameters.watermarkPosition.options.top-right'),
            value: 'top-right',
          },
          {
            name: t('videoMaker.parameters.watermarkPosition.options.center-left'),
            value: 'center-left',
          },
          { name: t('videoMaker.parameters.watermarkPosition.options.center'), value: 'center' },
          {
            name: t('videoMaker.parameters.watermarkPosition.options.center-right'),
            value: 'center-right',
          },
          {
            name: t('videoMaker.parameters.watermarkPosition.options.bottom-left'),
            value: 'bottom-left',
          },
          {
            name: t('videoMaker.parameters.watermarkPosition.options.bottom-center'),
            value: 'bottom-center',
          },
          {
            name: t('videoMaker.parameters.watermarkPosition.options.bottom-right'),
            value: 'bottom-right',
          },
        ],
        default: 'bottom-right',
        displayOptions: { show: { watermarkEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.watermarkOpacity.displayName'),
        name: 'watermarkOpacity',
        type: 'number',
        description: t('videoMaker.parameters.watermarkOpacity.description'),
        default: 0.8,
        placeholder: t('videoMaker.parameters.watermarkOpacity.placeholder'),
        typeOptions: { min: 0.1, max: 1.0, step: 0.1 },
        displayOptions: { show: { watermarkEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.watermarkScale.displayName'),
        name: 'watermarkScale',
        type: 'number',
        description: t('videoMaker.parameters.watermarkScale.description'),
        default: 20,
        placeholder: t('videoMaker.parameters.watermarkScale.placeholder'),
        typeOptions: { min: 1, max: 100 },
        displayOptions: { show: { watermarkEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.watermarkMargin.displayName'),
        name: 'watermarkMargin',
        type: 'number',
        description: t('videoMaker.parameters.watermarkMargin.description'),
        default: 10,
        placeholder: t('videoMaker.parameters.watermarkMargin.placeholder'),
        displayOptions: { show: { watermarkEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.textOverlayEnabled.displayName'),
        name: 'textOverlayEnabled',
        type: 'boolean',
        description: t('videoMaker.parameters.textOverlayEnabled.description'),
        default: false,
      },
      {
        displayName: t('videoMaker.parameters.textContent.displayName'),
        name: 'textContent',
        type: 'string',
        description: t('videoMaker.parameters.textContent.description'),
        default: '',
        placeholder: t('videoMaker.parameters.textContent.placeholder'),
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.textPerImage.displayName'),
        name: 'textPerImage',
        type: 'string',
        description: t('videoMaker.parameters.textPerImage.description'),
        default: '',
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.fontName.displayName'),
        name: 'fontName',
        type: 'string',
        description: t('videoMaker.parameters.fontName.description'),
        default: 'Arial',
        placeholder: t('videoMaker.parameters.fontName.placeholder'),
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.fontSize.displayName'),
        name: 'fontSize',
        type: 'number',
        description: t('videoMaker.parameters.fontSize.description'),
        default: 48,
        placeholder: t('videoMaker.parameters.fontSize.placeholder'),
        typeOptions: { min: 8, max: 200 },
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.fontColor.displayName'),
        name: 'fontColor',
        type: 'color',
        description: t('videoMaker.parameters.fontColor.description'),
        default: '#FFFFFF',
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.fontPath.displayName'),
        name: 'fontPath',
        type: 'string',
        description: t('videoMaker.parameters.fontPath.description'),
        default: '',
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.textPosition.displayName'),
        name: 'textPosition',
        type: 'options',
        description: t('videoMaker.parameters.textPosition.description'),
        options: [
          { name: t('videoMaker.parameters.textPosition.options.top-left'), value: 'top-left' },
          { name: t('videoMaker.parameters.textPosition.options.top-center'), value: 'top-center' },
          { name: t('videoMaker.parameters.textPosition.options.top-right'), value: 'top-right' },
          {
            name: t('videoMaker.parameters.textPosition.options.center-left'),
            value: 'center-left',
          },
          { name: t('videoMaker.parameters.textPosition.options.center'), value: 'center' },
          {
            name: t('videoMaker.parameters.textPosition.options.center-right'),
            value: 'center-right',
          },
          {
            name: t('videoMaker.parameters.textPosition.options.bottom-left'),
            value: 'bottom-left',
          },
          {
            name: t('videoMaker.parameters.textPosition.options.bottom-center'),
            value: 'bottom-center',
          },
          {
            name: t('videoMaker.parameters.textPosition.options.bottom-right'),
            value: 'bottom-right',
          },
          { name: t('videoMaker.parameters.textPosition.options.custom'), value: 'custom' },
        ],
        default: 'bottom-center',
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.textX.displayName'),
        name: 'textX',
        type: 'number',
        description: t('videoMaker.parameters.textX.description'),
        default: 0,
        displayOptions: { show: { textPosition: ['custom'] } },
      },
      {
        displayName: t('videoMaker.parameters.textY.displayName'),
        name: 'textY',
        type: 'number',
        description: t('videoMaker.parameters.textY.description'),
        default: 0,
        displayOptions: { show: { textPosition: ['custom'] } },
      },
      {
        displayName: t('videoMaker.parameters.textAnimation.displayName'),
        name: 'textAnimation',
        type: 'options',
        description: t('videoMaker.parameters.textAnimation.description'),
        options: [
          { name: t('videoMaker.parameters.textAnimation.options.none'), value: 'none' },
          { name: t('videoMaker.parameters.textAnimation.options.fade-in'), value: 'fade-in' },
          { name: t('videoMaker.parameters.textAnimation.options.fade-out'), value: 'fade-out' },
          { name: t('videoMaker.parameters.textAnimation.options.slide-in'), value: 'slide-in' },
          {
            name: t('videoMaker.parameters.textAnimation.options.typewriter'),
            value: 'typewriter',
          },
        ],
        default: 'none',
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.animationDuration.displayName'),
        name: 'animationDuration',
        type: 'number',
        description: t('videoMaker.parameters.animationDuration.description'),
        default: 0.5,
        displayOptions: { show: { textOverlayEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.retryCount.displayName'),
        name: 'retryCount',
        type: 'number',
        description: t('videoMaker.parameters.retryCount.description'),
        default: 0,
        typeOptions: { min: 0, max: 10 },
      },
      {
        displayName: t('videoMaker.parameters.retryDelay.displayName'),
        name: 'retryDelay',
        type: 'number',
        description: t('videoMaker.parameters.retryDelay.description'),
        default: 1000,
        typeOptions: { min: 0 },
      },
      {
        displayName: t('videoMaker.parameters.logLevel.displayName'),
        name: 'logLevel',
        type: 'options',
        description: t('videoMaker.parameters.logLevel.description'),
        options: [
          { name: t('videoMaker.parameters.logLevel.options.none'), value: 'none' },
          { name: t('videoMaker.parameters.logLevel.options.basic'), value: 'basic' },
          { name: t('videoMaker.parameters.logLevel.options.detailed'), value: 'detailed' },
        ],
        default: 'basic',
      },
      {
        displayName: t('videoMaker.parameters.cleanupTempFiles.displayName'),
        name: 'cleanupTempFiles',
        type: 'boolean',
        description: t('videoMaker.parameters.cleanupTempFiles.description'),
        default: true,
      },
    ] as INodeProperties[],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const result: INodeExecutionData[][] = [[]];
    const locale = normalizeLocale(process.env.N8N_DEFAULT_LOCALE);

    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      const tempFiles: string[] = [];
      let tmpDir = '';
      try {
        const options: VideoMakerOptions = {
          imagesSource: this.getNodeParameter('imagesSource', itemIndex) as 'binary' | 'url',
          imagesBinaryProperty: this.getNodeParameter('imagesBinaryProperty', itemIndex) as string,
          imageUrls: parseUrls((this.getNodeParameter('imageUrls', itemIndex) as string) || ''),
          audioSource: this.getNodeParameter('audioSource', itemIndex) as 'binary' | 'url' | 'none',
          audioBinaryProperty: this.getNodeParameter('audioBinaryProperty', itemIndex) as string,
          audioUrl: this.getNodeParameter('audioUrl', itemIndex) as string,
          outputFormat: this.getNodeParameter('outputFormat', itemIndex) as
            | 'mp4-h264'
            | 'mp4-h265'
            | 'webm',
          resolution: this.getNodeParameter('resolution', itemIndex) as
            | '1080p'
            | '720p'
            | '480p'
            | 'vertical-9-16'
            | 'square-1-1'
            | 'custom',
          customWidth: this.getNodeParameter('customWidth', itemIndex) as number,
          customHeight: this.getNodeParameter('customHeight', itemIndex) as number,
          quality: this.getNodeParameter('quality', itemIndex) as
            | 'low'
            | 'medium'
            | 'high'
            | 'ultra',
          fps: this.getNodeParameter('fps', itemIndex) as number,
          durationMode: this.getNodeParameter('durationMode', itemIndex) as
            | 'match-audio'
            | 'per-image-total'
            | 'custom',
          customDuration: this.getNodeParameter('customDuration', itemIndex) as number,
          defaultImageDuration: this.getNodeParameter('defaultImageDuration', itemIndex) as number,
          defaultTransition: this.getNodeParameter('defaultTransition', itemIndex) as
            | 'none'
            | 'fade'
            | 'slide-left'
            | 'slide-right'
            | 'slide-up'
            | 'slide-down'
            | 'dissolve'
            | 'zoom-in'
            | 'zoom-out'
            | 'wipe-left'
            | 'wipe-right'
            | 'wipe-up'
            | 'wipe-down'
            | 'rotate-clockwise'
            | 'rotate-counterclockwise',
          transitionDuration: this.getNodeParameter('transitionDuration', itemIndex) as number,
          kenBurnsEnabled: this.getNodeParameter('kenBurnsEnabled', itemIndex) as boolean,
          kenBurnsZoom: this.getNodeParameter('kenBurnsZoom', itemIndex) as number,
          kenBurnsDirection: this.getNodeParameter('kenBurnsDirection', itemIndex) as
            | 'zoom-in'
            | 'zoom-out'
            | 'pan-left'
            | 'pan-right'
            | 'pan-up'
            | 'pan-down',
          watermarkEnabled: this.getNodeParameter('watermarkEnabled', itemIndex) as boolean,
          watermarkSource: this.getNodeParameter('watermarkSource', itemIndex) as 'binary' | 'url',
          watermarkBinaryProperty: this.getNodeParameter(
            'watermarkBinaryProperty',
            itemIndex
          ) as string,
          watermarkUrl: this.getNodeParameter('watermarkUrl', itemIndex) as string,
          watermarkPosition: this.getNodeParameter('watermarkPosition', itemIndex) as
            | 'top-left'
            | 'top-center'
            | 'top-right'
            | 'center-left'
            | 'center'
            | 'center-right'
            | 'bottom-left'
            | 'bottom-center'
            | 'bottom-right',
          watermarkOpacity: this.getNodeParameter('watermarkOpacity', itemIndex) as number,
          watermarkScale: this.getNodeParameter('watermarkScale', itemIndex) as number,
          watermarkMargin: this.getNodeParameter('watermarkMargin', itemIndex) as number,
          textOverlayEnabled: this.getNodeParameter('textOverlayEnabled', itemIndex) as boolean,
          textContent: this.getNodeParameter('textContent', itemIndex) as string,
          textPerImage: parseTextPerImage(
            this.getNodeParameter('textPerImage', itemIndex) as string,
            locale
          ),
          fontName: this.getNodeParameter('fontName', itemIndex) as string,
          fontSize: this.getNodeParameter('fontSize', itemIndex) as number,
          fontColor: this.getNodeParameter('fontColor', itemIndex) as string,
          fontPath: this.getNodeParameter('fontPath', itemIndex) as string,
          textPosition: this.getNodeParameter('textPosition', itemIndex) as
            | 'top-left'
            | 'top-center'
            | 'top-right'
            | 'center-left'
            | 'center'
            | 'center-right'
            | 'bottom-left'
            | 'bottom-center'
            | 'bottom-right'
            | 'custom',
          textX: this.getNodeParameter('textX', itemIndex) as number,
          textY: this.getNodeParameter('textY', itemIndex) as number,
          textAnimation: this.getNodeParameter('textAnimation', itemIndex) as
            | 'none'
            | 'fade-in'
            | 'fade-out'
            | 'slide-in'
            | 'typewriter',
          animationDuration: this.getNodeParameter('animationDuration', itemIndex) as number,
          retryCount: this.getNodeParameter('retryCount', itemIndex) as number,
          retryDelay: this.getNodeParameter('retryDelay', itemIndex) as number,
          logLevel: this.getNodeParameter('logLevel', itemIndex) as 'none' | 'basic' | 'detailed',
          cleanupTempFiles: this.getNodeParameter('cleanupTempFiles', itemIndex) as boolean,
        };

        if (options.imageUrls.length === 0 && options.imagesSource === 'url') {
          throw new Error(t('videoMaker.errors.noImageUrls', locale));
        }

        tmpDir = (process.env.TMPDIR || '/tmp') + '/video_' + Date.now() + '_' + itemIndex;
        fs.mkdirSync(tmpDir, { recursive: true });

        const imagePaths: string[] = [];
        if (options.imagesSource === 'url') {
          for (const url of options.imageUrls) {
            const result = validateImageUrl(url, locale);
            if (!result.valid) throw new Error(result.errors[0]);
          }
        }
        if (options.imagesSource === 'binary') {
          const binaryData = items[itemIndex].binary?.[options.imagesBinaryProperty];
          if (!binaryData) {
            throw new Error(
              t('videoMaker.errors.binaryPropertyMissing', locale, {
                property: options.imagesBinaryProperty,
              })
            );
          }
          if (!binaryData.mimeType || !IMAGE_MIME_TYPES.has(binaryData.mimeType)) {
            throw new Error(
              t('videoMaker.errors.invalidMimeType', locale, {
                mimeType: binaryData.mimeType ?? 'unknown',
              })
            );
          }
          const ext = getFileExtension(binaryData.mimeType);
          const filePath = path.join(tmpDir, `img_${imagePaths.length}.${ext}`);
          fs.writeFileSync(filePath, binaryToBuffer(binaryData.data));
          imagePaths.push(filePath);
          tempFiles.push(filePath);
        } else {
          for (const url of options.imageUrls) {
            const filePath = path.join(tmpDir, `img_${imagePaths.length}.jpg`);
            const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000 });
            assertMediaType(response, 'image', locale);
            fs.writeFileSync(filePath, Buffer.from(response.data));
            imagePaths.push(filePath);
            tempFiles.push(filePath);
          }
        }

        if (imagePaths.length === 0) {
          throw new Error(t('videoMaker.errors.noImages', locale));
        }

        let audioPath: string | undefined;
        if (options.audioSource === 'binary') {
          const binaryData = items[itemIndex].binary?.[options.audioBinaryProperty];
          if (!binaryData) {
            throw new Error(
              t('videoMaker.errors.binaryPropertyMissing', locale, {
                property: options.audioBinaryProperty,
              })
            );
          }
          if (!binaryData.mimeType || !AUDIO_MIME_TYPES.has(binaryData.mimeType)) {
            throw new Error(
              t('videoMaker.errors.invalidMimeType', locale, {
                mimeType: binaryData.mimeType ?? 'unknown',
              })
            );
          }
          audioPath = path.join(tmpDir, 'audio.mp3');
          fs.writeFileSync(audioPath, binaryToBuffer(binaryData.data));
          tempFiles.push(audioPath);
        } else if (options.audioSource === 'url' && options.audioUrl) {
          audioPath = path.join(tmpDir, 'audio.mp3');
          const response = await axios.get(options.audioUrl, {
            responseType: 'arraybuffer',
            timeout: 30000,
          });
          assertMediaType(response, 'audio', locale);
          fs.writeFileSync(audioPath, Buffer.from(response.data));
          tempFiles.push(audioPath);
        }

        let watermarkPath: string | undefined;
        if (options.watermarkEnabled) {
          if (options.watermarkSource === 'binary') {
            const binaryData = items[itemIndex].binary?.[options.watermarkBinaryProperty];
            if (!binaryData) {
              throw new Error(
                t('videoMaker.errors.binaryPropertyMissing', locale, {
                  property: options.watermarkBinaryProperty,
                })
              );
            }
            watermarkPath = path.join(tmpDir, 'watermark.png');
            fs.writeFileSync(watermarkPath, binaryToBuffer(binaryData.data));
            tempFiles.push(watermarkPath);
          } else if (options.watermarkUrl) {
            watermarkPath = path.join(tmpDir, 'watermark.png');
            const response = await axios.get(options.watermarkUrl, {
              responseType: 'arraybuffer',
              timeout: 30000,
            });
            assertMediaType(response, 'image', locale);
            fs.writeFileSync(watermarkPath, Buffer.from(response.data));
            tempFiles.push(watermarkPath);
          }
        }

        const resolution =
          options.resolution === 'custom'
            ? { width: options.customWidth || 1920, height: options.customHeight || 1080 }
            : (RESOLUTION_PRESETS[options.resolution] ?? RESOLUTION_PRESETS['1080p']);
        const outputExt = options.outputFormat === 'webm' ? 'webm' : 'mp4';
        const outputPath = path.join(tmpDir, `output.${outputExt}`);

        const audioDuration = audioPath ? await probeDuration(audioPath) : 0;
        const totalDuration =
          options.durationMode === 'custom'
            ? (options.customDuration ?? options.defaultImageDuration)
            : options.durationMode === 'match-audio' && audioDuration > 0
              ? audioDuration
              : options.defaultImageDuration * imagePaths.length;
        const durationPerImage = Math.max(0.1, totalDuration / imagePaths.length);
        const processedImages: ProcessedImage[] = imagePaths.map((imagePath, index) => ({
          path: imagePath,
          width: resolution.width,
          height: resolution.height,
          duration: durationPerImage,
          order: index,
          kenBurnsEnabled: options.kenBurnsEnabled,
          kenBurnsZoom: options.kenBurnsZoom,
          kenBurnsDirection: options.kenBurnsDirection,
        }));
        const processedAudio = audioPath ? { path: audioPath, duration: audioDuration } : undefined;
        const processedWatermark = watermarkPath
          ? { path: watermarkPath, width: 1, height: 1, duration: 1, order: 0 }
          : undefined;

        const cmd = createFFmpegCommand({
          images: processedImages,
          audio: processedAudio,
          options,
          outputPath,
          progressCallback: () => undefined,
          watermark: processedWatermark,
        });

        if (options.logLevel !== 'none') {
          console.log(t('videoMaker.logs.creatingVideo', locale));
        }

        await new Promise<void>((resolve, reject) => {
          exec(cmd, (error) => {
            if (error) reject(error);
            else resolve();
          });
        });

        if (!fs.existsSync(outputPath)) {
          throw new Error(t('videoMaker.errors.noOutput', locale));
        }

        const fileBuffer = fs.readFileSync(outputPath);
        const isWebm = options.outputFormat === 'webm';

        result[0].push({
          binary: {
            data: {
              data: fileBuffer.toString('base64'),
              mimeType: isWebm ? 'video/webm' : 'video/mp4',
              fileExtension: isWebm ? 'webm' : 'mp4',
              fileName: `video_${Date.now()}.${isWebm ? 'webm' : 'mp4'}`,
            },
          },
          json: {
            success: true,
            format: options.outputFormat,
            resolution: `${resolution.width}x${resolution.height}`,
            createdAt: new Date().toISOString(),
          },
        });

        if (options.cleanupTempFiles) {
          cleanup(tempFiles.concat([tmpDir]));
        }
      } catch (error) {
        if (tmpDir) {
          try {
            fs.rmSync(tmpDir, { recursive: true, force: true });
          } catch {
            // Best-effort cleanup; do not mask the original error.
          }
        }
        // Throw so n8n marks the item/workflow as failed and retry logic applies.
        throw error instanceof Error ? error : new Error(String(error));
      }
    }

    return result;
  }
}

function probeDuration(filePath: string): Promise<number> {
  return new Promise((resolve) => {
    const readWithFfprobe = () =>
      new Promise<number>((resolveProbe) => {
        execFile(
          'ffprobe',
          [
            '-v',
            'error',
            '-show_entries',
            'format=duration',
            '-of',
            'default=noprint_wrappers=1:nokey=1',
            filePath,
          ],
          (error, stdout) => {
            if (error) {
              resolveProbe(0);
              return;
            }
            const duration = Number.parseFloat(stdout);
            resolveProbe(Number.isFinite(duration) ? duration : 0);
          }
        );
      });

    const readWithFfmpeg = () =>
      new Promise<number>((resolveFfmpeg) => {
        const binary = ffmpegStatic || 'ffmpeg';
        execFile(binary, ['-i', filePath], (_error, _stdout, stderr) => {
          const match = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr ?? '');
          if (!match) {
            resolveFfmpeg(0);
            return;
          }
          const hours = Number(match[1]);
          const minutes = Number(match[2]);
          const seconds = Number(match[3]);
          resolveFfmpeg(hours * 3600 + minutes * 60 + seconds);
        });
      });

    readWithFfprobe().then((duration) => {
      if (duration > 0) {
        resolve(duration);
        return;
      }
      // ffprobe is not always available (e.g. only ffmpeg-static is bundled).
      readWithFfmpeg().then(resolve);
    });
  });
}

function parseTextPerImage(
  value: string,
  locale: SupportedLocale
): Array<{ index: number; text: string }> {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) {
      throw new Error('expected a JSON array');
    }
    return parsed
      .filter((item) => item && typeof item.index === 'number' && typeof item.text === 'string')
      .map((item) => ({ index: item.index, text: item.text }));
  } catch (error) {
    throw new Error(
      t('videoMaker.errors.invalidTextPerImage', locale, {
        message: error instanceof Error ? error.message : String(error),
      })
    );
  }
}

function assertMediaType(
  response: AxiosResponse,
  expected: 'image' | 'audio',
  locale: SupportedLocale
): void {
  const raw = response.headers?.['content-type'];
  const contentType = Array.isArray(raw) ? raw[0] : raw;
  if (typeof contentType !== 'string') return;

  const mime = contentType.split(';')[0].trim().toLowerCase();
  const expectedPrefix = expected === 'image' ? 'image/' : 'audio/';
  if (!mime.startsWith(expectedPrefix)) {
    throw new Error(t('videoMaker.errors.invalidContentType', locale, { contentType: mime }));
  }
}

function cleanup(paths: string[]): void {
  for (const filePath of paths) {
    try {
      if (fs.existsSync(filePath)) {
        const stat = fs.statSync(filePath);
        if (stat.isDirectory()) fs.rmSync(filePath, { recursive: true, force: true });
        else fs.unlinkSync(filePath);
      }
    } catch {
      // Best-effort cleanup.
    }
  }
}

function binaryToBuffer(data: unknown): Buffer {
  if (Buffer.isBuffer(data)) return data;
  return Buffer.from(String(data), 'base64');
}

function parseUrls(input: string): string[] {
  const urlPattern = /(https?:\/\/[^\s]+)/g;
  try {
    const parsed = JSON.parse(input);
    if (Array.isArray(parsed)) return parsed.filter((url: unknown) => typeof url === 'string');
  } catch {
    // Fall through to line/whitespace extraction.
  }
  return input.match(urlPattern) ?? [];
}

function getFileExtension(mimeType?: string): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/bmp': 'bmp',
    'image/tiff': 'tif',
  };
  return (mimeType && map[mimeType]) || 'jpg';
}
