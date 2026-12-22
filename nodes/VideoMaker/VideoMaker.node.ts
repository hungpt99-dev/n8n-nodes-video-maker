import {
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  INodeProperties,
  NodeOperationError,
} from 'n8n-workflow';
import * as fs from 'fs';
import * as path from 'path';
import axios, { type AxiosResponse } from 'axios';
import { execFile, spawn } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';
import { createFFmpegCommand } from '../../lib/ffmpeg/commands';
import { createThumbnailCommand, parseFfmpegTime } from '../../lib/ffmpeg/thumbnail';
import { scalePreviewResolution, validateVideoLength } from '../../lib/ffmpeg/features';
import { parseCaptions } from '../../lib/captions/parse';
import { t, getLocale, normalizeLocale } from '../../lib/i18n';
import type { SupportedLocale } from '../../lib/i18n';
import { validateImageUrl } from '../../lib/utils/validation';
import { parseCaptionStyle, parseImageItems, parseJobs } from '../../lib/utils/inputs';
import { parseFfmpegProgress, ProgressWebhook } from '../../lib/utils/progressWebhook';
import { isTransientError, withRetry } from '../../lib/utils/retry';
import type {
  CaptionStyle,
  CropMode,
  ImageItem,
  ProcessedImage,
  VideoMakerOptions,
} from '../../lib/types';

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
        displayName: t('videoMaker.parameters.imageItems.displayName'),
        name: 'imageItems',
        type: 'json',
        description: t('videoMaker.parameters.imageItems.description'),
        default: '',
        placeholder: t('videoMaker.parameters.imageItems.placeholder'),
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
        displayName: t('videoMaker.parameters.voiceoverUrl.displayName'),
        name: 'voiceoverUrl',
        type: 'string',
        description: t('videoMaker.parameters.voiceoverUrl.description'),
        default: '',
        placeholder: t('videoMaker.parameters.voiceoverUrl.placeholder'),
      },
      {
        displayName: t('videoMaker.parameters.bgmUrl.displayName'),
        name: 'bgmUrl',
        type: 'string',
        description: t('videoMaker.parameters.bgmUrl.description'),
        default: '',
        placeholder: t('videoMaker.parameters.bgmUrl.placeholder'),
      },
      {
        displayName: t('videoMaker.parameters.bgmVolume.displayName'),
        name: 'bgmVolume',
        type: 'number',
        description: t('videoMaker.parameters.bgmVolume.description'),
        default: 0.3,
        typeOptions: { min: 0, max: 1, step: 0.05 },
        displayOptions: { show: { bgmUrl: [{ _cnd: { not: '' } }] } },
      },
      {
        displayName: t('videoMaker.parameters.duckingEnabled.displayName'),
        name: 'duckingEnabled',
        type: 'boolean',
        description: t('videoMaker.parameters.duckingEnabled.description'),
        default: true,
        displayOptions: { show: { bgmUrl: [{ _cnd: { not: '' } }] } },
      },
      {
        displayName: t('videoMaker.parameters.duckingLevel.displayName'),
        name: 'duckingLevel',
        type: 'number',
        description: t('videoMaker.parameters.duckingLevel.description'),
        default: -12,
        typeOptions: { min: -40, max: 0, step: 1 },
        displayOptions: { show: { bgmUrl: [{ _cnd: { not: '' } }], duckingEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.bgmFadeOutSeconds.displayName'),
        name: 'bgmFadeOutSeconds',
        type: 'number',
        description: t('videoMaker.parameters.bgmFadeOutSeconds.description'),
        default: 1,
        typeOptions: { min: 0, max: 10, step: 0.1 },
        displayOptions: { show: { bgmUrl: [{ _cnd: { not: '' } }] } },
      },
      {
        displayName: t('videoMaker.parameters.normalizeAudio.displayName'),
        name: 'normalizeAudio',
        type: 'boolean',
        description: t('videoMaker.parameters.normalizeAudio.description'),
        default: true,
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
        displayName: t('videoMaker.parameters.cropMode.displayName'),
        name: 'cropMode',
        type: 'options',
        description: t('videoMaker.parameters.cropMode.description'),
        options: [
          { name: t('videoMaker.parameters.cropMode.options.none'), value: 'none' },
          { name: t('videoMaker.parameters.cropMode.options.pad'), value: 'pad' },
          { name: t('videoMaker.parameters.cropMode.options.crop-center'), value: 'crop-center' },
          { name: t('videoMaker.parameters.cropMode.options.crop-smart'), value: 'crop-smart' },
        ],
        default: 'none',
        displayOptions: { hide: { kenBurnsEnabled: [true] } },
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
        displayName: t('videoMaker.parameters.captions.displayName'),
        name: 'captions',
        type: 'string',
        typeOptions: { rows: 5 },
        description: t('videoMaker.parameters.captions.description'),
        default: '',
        placeholder: t('videoMaker.parameters.captions.placeholder'),
      },
      {
        displayName: t('videoMaker.parameters.captionStyle.displayName'),
        name: 'captionStyle',
        type: 'json',
        description: t('videoMaker.parameters.captionStyle.description'),
        default: '',
        placeholder: t('videoMaker.parameters.captionStyle.placeholder'),
        displayOptions: { show: { captions: [{ _cnd: { not: '' } }] } },
      },
      {
        displayName: t('videoMaker.parameters.thumbnailEnabled.displayName'),
        name: 'thumbnailEnabled',
        type: 'boolean',
        description: t('videoMaker.parameters.thumbnailEnabled.description'),
        default: true,
      },
      {
        displayName: t('videoMaker.parameters.thumbnailTime.displayName'),
        name: 'thumbnailTime',
        type: 'number',
        description: t('videoMaker.parameters.thumbnailTime.description'),
        default: 0.5,
        typeOptions: { min: 0, step: 0.1 },
        displayOptions: { show: { thumbnailEnabled: [true] } },
      },
      {
        displayName: t('videoMaker.parameters.progressWebhookUrl.displayName'),
        name: 'progressWebhookUrl',
        type: 'string',
        description: t('videoMaker.parameters.progressWebhookUrl.description'),
        default: '',
        placeholder: t('videoMaker.parameters.progressWebhookUrl.placeholder'),
      },
      {
        displayName: t('videoMaker.parameters.previewMode.displayName'),
        name: 'previewMode',
        type: 'boolean',
        description: t('videoMaker.parameters.previewMode.description'),
        default: false,
      },
      {
        displayName: t('videoMaker.parameters.minDuration.displayName'),
        name: 'minDuration',
        type: 'number',
        description: t('videoMaker.parameters.minDuration.description'),
        default: 3,
        typeOptions: { min: 0, step: 0.1 },
      },
      {
        displayName: t('videoMaker.parameters.maxDuration.displayName'),
        name: 'maxDuration',
        type: 'number',
        description: t('videoMaker.parameters.maxDuration.description'),
        default: 60,
        typeOptions: { min: 1, step: 1 },
      },
      {
        displayName: t('videoMaker.parameters.jobs.displayName'),
        name: 'jobs',
        type: 'json',
        description: t('videoMaker.parameters.jobs.description'),
        default: '',
        placeholder: t('videoMaker.parameters.jobs.placeholder'),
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
      const baseParams = collectParameters.call(this, itemIndex);
      const jobs = parseJobs(String(baseParams.jobs ?? ''), locale);
      const variants: Array<Record<string, unknown>> = jobs.length > 0 ? jobs : [{}];
      for (const job of variants) {
        const params = { ...baseParams, ...job };
        const options = buildOptions(params, locale);
        try {
          result[0].push(await renderVideo(this, itemIndex, options, items, locale));
        } catch (error) {
          throw new NodeOperationError(
            this.getNode(),
            error instanceof Error ? error : new Error(String(error)),
            { itemIndex }
          );
        }
      }
    }

    return result;
  }
}

function collectParameters(this: IExecuteFunctions, itemIndex: number): Record<string, unknown> {
  const names = [
    'imagesSource',
    'imagesBinaryProperty',
    'imageUrls',
    'imageItems',
    'audioSource',
    'audioBinaryProperty',
    'audioUrl',
    'outputFormat',
    'resolution',
    'customWidth',
    'customHeight',
    'quality',
    'fps',
    'durationMode',
    'customDuration',
    'defaultImageDuration',
    'defaultTransition',
    'transitionDuration',
    'kenBurnsEnabled',
    'kenBurnsZoom',
    'kenBurnsDirection',
    'watermarkEnabled',
    'watermarkSource',
    'watermarkBinaryProperty',
    'watermarkUrl',
    'watermarkPosition',
    'watermarkOpacity',
    'watermarkScale',
    'watermarkMargin',
    'textOverlayEnabled',
    'textContent',
    'textPerImage',
    'fontName',
    'fontSize',
    'fontColor',
    'fontPath',
    'textPosition',
    'textX',
    'textY',
    'textAnimation',
    'animationDuration',
    'captions',
    'captionStyle',
    'cropMode',
    'voiceoverUrl',
    'bgmUrl',
    'bgmVolume',
    'duckingEnabled',
    'duckingLevel',
    'bgmFadeOutSeconds',
    'normalizeAudio',
    'thumbnailEnabled',
    'thumbnailTime',
    'progressWebhookUrl',
    'previewMode',
    'minDuration',
    'maxDuration',
    'retryCount',
    'retryDelay',
    'logLevel',
    'cleanupTempFiles',
    'jobs',
  ];
  const raw: Record<string, unknown> = {};
  for (const name of names) raw[name] = this.getNodeParameter(name, itemIndex);
  return raw;
}

function toNumber(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildOptions(raw: Record<string, unknown>, locale: SupportedLocale): VideoMakerOptions {
  const imageUrls = Array.isArray(raw.imageUrls)
    ? (raw.imageUrls as unknown[]).map(String)
    : parseUrls(String(raw.imageUrls ?? ''));
  const imageItems = parseImageItems(
    Array.isArray(raw.imageItems) ? JSON.stringify(raw.imageItems) : String(raw.imageItems ?? ''),
    locale
  );
  const captionStyle =
    raw.captionStyle && typeof raw.captionStyle === 'object'
      ? (raw.captionStyle as Partial<CaptionStyle>)
      : parseCaptionStyle(String(raw.captionStyle ?? ''), locale);
  const textPerImageValue = Array.isArray(raw.textPerImage)
    ? JSON.stringify(raw.textPerImage)
    : String(raw.textPerImage ?? '');

  return {
    imagesSource: raw.imagesSource as 'binary' | 'url',
    imagesBinaryProperty: String(raw.imagesBinaryProperty ?? 'data'),
    imageUrls,
    imageItems,
    audioSource: raw.audioSource as 'binary' | 'url' | 'none',
    audioBinaryProperty: String(raw.audioBinaryProperty ?? 'data'),
    audioUrl: String(raw.audioUrl ?? ''),
    outputFormat: raw.outputFormat as VideoMakerOptions['outputFormat'],
    resolution: raw.resolution as VideoMakerOptions['resolution'],
    customWidth: toNumber(raw.customWidth, 1920),
    customHeight: toNumber(raw.customHeight, 1080),
    quality: raw.quality as VideoMakerOptions['quality'],
    fps: toNumber(raw.fps, 30),
    durationMode: raw.durationMode as VideoMakerOptions['durationMode'],
    customDuration: toNumber(raw.customDuration, 10),
    defaultImageDuration: toNumber(raw.defaultImageDuration, 3),
    defaultTransition: raw.defaultTransition as VideoMakerOptions['defaultTransition'],
    transitionDuration: toNumber(raw.transitionDuration, 0.5),
    kenBurnsEnabled: Boolean(raw.kenBurnsEnabled),
    kenBurnsZoom: toNumber(raw.kenBurnsZoom, 1.2),
    kenBurnsDirection: raw.kenBurnsDirection as VideoMakerOptions['kenBurnsDirection'],
    watermarkEnabled: Boolean(raw.watermarkEnabled),
    watermarkSource: raw.watermarkSource as 'binary' | 'url',
    watermarkBinaryProperty: String(raw.watermarkBinaryProperty ?? 'data'),
    watermarkUrl: String(raw.watermarkUrl ?? ''),
    watermarkPosition: raw.watermarkPosition as VideoMakerOptions['watermarkPosition'],
    watermarkOpacity: toNumber(raw.watermarkOpacity, 0.8),
    watermarkScale: toNumber(raw.watermarkScale, 20),
    watermarkMargin: toNumber(raw.watermarkMargin, 10),
    textOverlayEnabled: Boolean(raw.textOverlayEnabled),
    textContent: String(raw.textContent ?? ''),
    textPerImage: parseTextPerImage(textPerImageValue, locale),
    fontName: String(raw.fontName ?? 'Arial'),
    fontSize: toNumber(raw.fontSize, 48),
    fontColor: String(raw.fontColor ?? '#FFFFFF'),
    fontPath: String(raw.fontPath ?? ''),
    textPosition: raw.textPosition as VideoMakerOptions['textPosition'],
    textX: toNumber(raw.textX, 0),
    textY: toNumber(raw.textY, 0),
    textAnimation: raw.textAnimation as VideoMakerOptions['textAnimation'],
    animationDuration: toNumber(raw.animationDuration, 0.5),
    cropMode: raw.cropMode as CropMode,
    captionSrt: String(raw.captions ?? ''),
    captionStyle,
    voiceoverUrl: String(raw.voiceoverUrl ?? ''),
    bgmUrl: String(raw.bgmUrl ?? ''),
    bgmVolume: toNumber(raw.bgmVolume, 0.3),
    duckingEnabled: Boolean(raw.duckingEnabled),
    duckingLevel: toNumber(raw.duckingLevel, -12),
    bgmFadeOutSeconds: toNumber(raw.bgmFadeOutSeconds, 1),
    normalizeAudio: raw.normalizeAudio === undefined ? true : Boolean(raw.normalizeAudio),
    thumbnailEnabled: Boolean(raw.thumbnailEnabled),
    thumbnailTime: toNumber(raw.thumbnailTime, 0.5),
    progressWebhookUrl: String(raw.progressWebhookUrl ?? ''),
    previewMode: Boolean(raw.previewMode),
    minDuration: toNumber(raw.minDuration, 3),
    maxDuration: toNumber(raw.maxDuration, 60),
    retryCount: toNumber(raw.retryCount, 0),
    retryDelay: toNumber(raw.retryDelay, 1000),
    logLevel: raw.logLevel as VideoMakerOptions['logLevel'],
    cleanupTempFiles: Boolean(raw.cleanupTempFiles),
  };
}

async function downloadToFile(
  url: string,
  filePath: string,
  expected: 'image' | 'audio',
  locale: SupportedLocale,
  retry: { count: number; delay: number }
): Promise<void> {
  await withRetry(
    async () => {
      const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000 });
      assertMediaType(response, expected, locale);
      fs.writeFileSync(filePath, Buffer.from(response.data));
    },
    {
      retries: retry.count,
      delayMs: retry.delay,
      shouldRetry: isTransientError,
    }
  );
}

async function renderVideo(
  ctx: IExecuteFunctions,
  itemIndex: number,
  options: VideoMakerOptions,
  items: INodeExecutionData[],
  locale: SupportedLocale
): Promise<INodeExecutionData> {
  const tempFiles: string[] = [];
  let tmpDir = '';
  const jobId = `video_${Date.now()}_${itemIndex}`;
  const webhook = options.progressWebhookUrl
    ? new ProgressWebhook({ url: options.progressWebhookUrl, jobId })
    : undefined;

  try {
    if (options.captionSrt) {
      const cues = parseCaptions(options.captionSrt);
      if (cues.length === 0) {
        throw new Error(
          t('videoMaker.errors.invalidCaptions', locale, { message: 'no subtitle cues found' })
        );
      }
    }

    tmpDir = (process.env.TMPDIR || '/tmp') + '/' + jobId;
    fs.mkdirSync(tmpDir, { recursive: true });

    const retry = { count: options.retryCount, delay: options.retryDelay };
    const imageEntries: ImageItem[] =
      options.imageItems && options.imageItems.length > 0
        ? options.imageItems
        : options.imagesSource === 'url'
          ? options.imageUrls.map((url) => ({ url }))
          : [];

    const imagePaths: string[] = [];
    const imageDurations: Array<number | undefined> = [];
    const imageTexts: Array<string | undefined> = [];

    if (options.imagesSource === 'binary' && imageEntries.length === 0) {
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
      const filePath = path.join(tmpDir, `img_0.${ext}`);
      fs.writeFileSync(filePath, binaryToBuffer(binaryData.data));
      imagePaths.push(filePath);
      tempFiles.push(filePath);
    } else {
      for (const entry of imageEntries) {
        const filePath = path.join(tmpDir, `img_${imagePaths.length}.jpg`);
        if (entry.binaryProperty) {
          const binaryData = items[itemIndex].binary?.[entry.binaryProperty];
          if (!binaryData) {
            throw new Error(
              t('videoMaker.errors.binaryPropertyMissing', locale, {
                property: entry.binaryProperty,
              })
            );
          }
          fs.writeFileSync(filePath, binaryToBuffer(binaryData.data));
        } else if (entry.url) {
          const checked = validateImageUrl(entry.url, locale);
          if (!checked.valid) throw new Error(checked.errors[0]);
          await downloadToFile(entry.url, filePath, 'image', locale, retry);
        } else {
          continue;
        }
        imagePaths.push(filePath);
        imageDurations.push(entry.duration);
        imageTexts.push(entry.text);
        tempFiles.push(filePath);
      }
    }

    if (imagePaths.length === 0) {
      throw new Error(t('videoMaker.errors.noImages', locale));
    }
    await webhook?.send(5, 'downloading');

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
      await downloadToFile(options.audioUrl, audioPath, 'audio', locale, retry);
      tempFiles.push(audioPath);
    }

    let voiceoverPath: string | undefined;
    if (options.voiceoverUrl) {
      voiceoverPath = path.join(tmpDir, 'voiceover.mp3');
      await downloadToFile(options.voiceoverUrl, voiceoverPath, 'audio', locale, retry);
      tempFiles.push(voiceoverPath);
    }

    let bgmPath: string | undefined;
    if (options.bgmUrl) {
      bgmPath = path.join(tmpDir, 'bgm.mp3');
      await downloadToFile(options.bgmUrl, bgmPath, 'audio', locale, retry);
      tempFiles.push(bgmPath);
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
        await downloadToFile(options.watermarkUrl, watermarkPath, 'image', locale, retry);
        tempFiles.push(watermarkPath);
      }
    }
    await webhook?.send(15, 'downloading');

    const baseResolution =
      options.resolution === 'custom'
        ? { width: options.customWidth || 1920, height: options.customHeight || 1080 }
        : (RESOLUTION_PRESETS[options.resolution] ?? RESOLUTION_PRESETS['1080p']);
    const resolution = options.previewMode
      ? scalePreviewResolution(baseResolution)
      : baseResolution;

    const audioDuration = audioPath ? await probeDuration(audioPath) : 0;
    const voiceoverDuration = voiceoverPath ? await probeDuration(voiceoverPath) : 0;
    const bgmDuration = bgmPath ? await probeDuration(bgmPath) : undefined;
    const primaryAudioDuration = voiceoverDuration > 0 ? voiceoverDuration : audioDuration;

    const hasItemDurations = imageDurations.some((d) => d !== undefined && d > 0);
    let totalDuration: number;
    if (options.durationMode === 'custom') {
      totalDuration = options.customDuration ?? options.defaultImageDuration;
    } else if (options.durationMode === 'match-audio' && primaryAudioDuration > 0) {
      totalDuration = primaryAudioDuration;
    } else if (hasItemDurations) {
      totalDuration = imageDurations.reduce(
        (sum, d) => sum + (d && d > 0 ? d : options.defaultImageDuration),
        0
      );
    } else {
      totalDuration = options.defaultImageDuration * imagePaths.length;
    }

    const previewLimit = 5;
    if (options.previewMode) totalDuration = Math.min(totalDuration, previewLimit);

    const minDuration = options.minDuration ?? 3;
    const maxDuration = options.maxDuration ?? 60;
    if (!options.previewMode) {
      const lengthCheck = validateVideoLength(totalDuration, {
        min: minDuration,
        max: maxDuration,
      });
      if (!lengthCheck.valid) {
        const key =
          lengthCheck.warning === 'too-short'
            ? 'videoMaker.errors.durationTooShort'
            : 'videoMaker.errors.durationTooLong';
        throw new Error(
          t(key, locale, {
            duration: totalDuration.toFixed(2),
            min: minDuration,
            max: maxDuration,
          })
        );
      }
    }

    const durationScale =
      hasItemDurations && totalDuration > 0
        ? totalDuration /
          imageDurations.reduce(
            (sum, d) => sum + (d && d > 0 ? d : options.defaultImageDuration),
            0
          )
        : 1;
    const durationPerImage = Math.max(0.1, totalDuration / imagePaths.length);

    const mergedTexts: Array<{ index: number; text: string }> = [...(options.textPerImage ?? [])];
    imageTexts.forEach((text, index) => {
      if (text && !mergedTexts.some((entry) => entry.index === index)) {
        mergedTexts.push({ index, text });
      }
    });
    const hasImageTexts = imageTexts.some(Boolean);
    const effectiveOptions: VideoMakerOptions = {
      ...options,
      textPerImage: mergedTexts,
      textOverlayEnabled: options.textOverlayEnabled || hasImageTexts,
      resolution: options.previewMode ? 'custom' : options.resolution,
      customWidth: resolution.width,
      customHeight: resolution.height,
      quality: options.previewMode ? 'low' : options.quality,
    };

    const processedImages: ProcessedImage[] = imagePaths.map((imagePath, index) => ({
      path: imagePath,
      width: resolution.width,
      height: resolution.height,
      duration:
        hasItemDurations && imageDurations[index] && imageDurations[index]! > 0
          ? Math.max(0.1, imageDurations[index]! * durationScale)
          : durationPerImage,
      order: index,
      kenBurnsEnabled: options.kenBurnsEnabled,
      kenBurnsZoom: options.kenBurnsZoom,
      kenBurnsDirection: options.kenBurnsDirection,
    }));
    const processedAudio = audioPath ? { path: audioPath, duration: audioDuration } : undefined;
    const processedVoiceover = voiceoverPath
      ? { path: voiceoverPath, duration: voiceoverDuration }
      : undefined;
    const processedBgm = bgmPath ? { path: bgmPath, duration: bgmDuration ?? 0 } : undefined;
    const processedWatermark = watermarkPath
      ? { path: watermarkPath, width: 1, height: 1, duration: 1, order: 0 }
      : undefined;

    const outputExt = options.outputFormat === 'webm' ? 'webm' : 'mp4';
    const outputPath = path.join(tmpDir, `output.${outputExt}`);

    const cmd = createFFmpegCommand({
      images: processedImages,
      audio: processedAudio,
      options: effectiveOptions,
      outputPath,
      progressCallback: () => undefined,
      watermark: processedWatermark,
      voiceover: processedVoiceover,
      bgm: processedBgm,
      bgmDuration,
      videoDuration: totalDuration,
    });

    if (options.logLevel !== 'none') {
      console.log(t('videoMaker.logs.creatingVideo', locale));
    }

    await withRetry(
      () =>
        runFFmpeg(cmd, {
          totalDuration,
          onProgress: (percent) => {
            void webhook?.send(percent, 'rendering');
          },
        }),
      {
        retries: options.retryCount,
        delayMs: options.retryDelay,
        shouldRetry: isTransientError,
        onRetry: (error, attempt) => {
          if (options.logLevel !== 'none') {
            console.warn(
              t('videoMaker.errors.ffmpegRetry', locale, {
                attempt,
                retries: options.retryCount,
                message: error instanceof Error ? error.message : String(error),
              })
            );
          }
        },
      }
    );

    if (!fs.existsSync(outputPath)) {
      throw new Error(t('videoMaker.errors.noOutput', locale));
    }

    let thumbnailBuffer: Buffer | undefined;
    if (options.thumbnailEnabled) {
      const thumbnailPath = path.join(tmpDir, 'thumbnail.jpg');
      await runFFmpeg(
        createThumbnailCommand(
          outputPath,
          thumbnailPath,
          options.thumbnailTime ?? 0.5,
          ffmpegStatic || 'ffmpeg'
        )
      );
      if (fs.existsSync(thumbnailPath)) {
        thumbnailBuffer = fs.readFileSync(thumbnailPath);
        tempFiles.push(thumbnailPath);
      }
    }

    const fileBuffer = fs.readFileSync(outputPath);
    const isWebm = options.outputFormat === 'webm';
    const binary: Record<
      string,
      { data: string; mimeType: string; fileExtension: string; fileName: string }
    > = {
      data: {
        data: fileBuffer.toString('base64'),
        mimeType: isWebm ? 'video/webm' : 'video/mp4',
        fileExtension: isWebm ? 'webm' : 'mp4',
        fileName: `video_${Date.now()}.${isWebm ? 'webm' : 'mp4'}`,
      },
    };
    if (thumbnailBuffer) {
      binary.thumbnail = {
        data: thumbnailBuffer.toString('base64'),
        mimeType: 'image/jpeg',
        fileExtension: 'jpg',
        fileName: `thumbnail_${Date.now()}.jpg`,
      };
    }

    await webhook?.send(100, 'completed');

    return {
      binary,
      json: {
        success: true,
        format: options.outputFormat,
        resolution: `${resolution.width}x${resolution.height}`,
        duration: Number(totalDuration.toFixed(2)),
        createdAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    await webhook?.send(0, 'failed', error instanceof Error ? error.message : String(error));
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Best-effort cleanup; do not mask the original error.
      }
    }
    // Throw so n8n marks the item/workflow as failed and retry logic applies.
    throw error instanceof Error ? error : new Error(String(error));
  } finally {
    if (options.cleanupTempFiles && tmpDir) {
      cleanup(tempFiles);
    }
  }
}

function runFFmpeg(
  command: string,
  options: {
    totalDuration?: number;
    onProgress?: (percent: number) => void;
  } = {}
): Promise<string> {
  return new Promise((resolve, reject) => {
    const binary = ffmpegStatic || 'ffmpeg';
    const resolved = command.startsWith('ffmpeg ')
      ? command.replace(/^ffmpeg /, `"${binary}" `)
      : command;
    const proc = spawn(resolved, { shell: true });
    let stderr = '';
    let buffer = '';
    proc.stderr?.on('data', (data: Buffer) => {
      const chunk = data.toString();
      stderr += chunk;
      buffer += chunk;
      const lines = buffer.split(/\r?\n|\r/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const seconds = parseFfmpegTime(line);
        if (seconds !== null && options.totalDuration) {
          options.onProgress?.(parseFfmpegProgress(seconds, options.totalDuration));
        }
      }
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) {
        resolve(stderr);
        return;
      }
      const tail = stderr.trim().split('\n').slice(-8).join(' ');
      reject(
        new Error(
          t('videoMaker.errors.ffmpegFailed', getLocale(), {
            message: tail || `ffmpeg exited with code ${code}`,
          })
        )
      );
    });
  });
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
