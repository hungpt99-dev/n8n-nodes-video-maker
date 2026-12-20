import * as fs from 'fs';
import * as path from 'path';

import type { INodeProperties, INodeTypeDescription } from 'n8n-workflow';
import { VideoMaker } from '../nodes/VideoMaker/VideoMaker.node';

const workflowsDir = path.join(__dirname, '..', 'workflows');
const description = new VideoMaker().description as INodeTypeDescription;
const properties = new Map<string, INodeProperties>(
  (description.properties ?? []).map((property) => [property.name, property])
);

interface WorkflowNode {
  type?: string;
  name?: string;
  typeVersion?: number;
  parameters?: Record<string, unknown>;
}

function loadWorkflow(file: string): {
  name: string;
  nodes: WorkflowNode[];
  connections: Record<string, unknown>;
} {
  return JSON.parse(fs.readFileSync(path.join(workflowsDir, file), 'utf8'));
}

function assertValidParameters(node: WorkflowNode): void {
  for (const [key, value] of Object.entries(node.parameters ?? {})) {
    const property = properties.get(key);
    expect(property).toBeDefined();
    if (property.type === 'options') {
      const options = property.options ?? [];
      const values = (options as { value: string }[]).map((option) => option.value);
      expect(values).toContain(value);
    }
  }
}

describe('workflow templates', () => {
  const files = fs.readdirSync(workflowsDir).filter((file) => file.endsWith('.json'));

  it('ships at least three importable templates', () => {
    expect(files.length).toBeGreaterThanOrEqual(3);
  });

  it.each(files)('%s is valid, importable and uses the packaged node type', (file) => {
    const workflow = loadWorkflow(file);

    expect(typeof workflow.name).toBe('string');
    expect(workflow.name.length).toBeGreaterThan(0);
    expect(Array.isArray(workflow.nodes)).toBe(true);
    expect(workflow.nodes.length).toBeGreaterThanOrEqual(2);
    expect(workflow.connections).toBeDefined();

    const videoNode = workflow.nodes.find(
      (node: WorkflowNode) => node.type === 'n8n-nodes-video-maker.videoMaker'
    );
    expect(videoNode).toBeDefined();
    expect(videoNode!.typeVersion).toBe(1);
    expect(videoNode!.name).toBe('Video Maker');

    // Every supplied parameter must exist on the node with a valid value,
    // otherwise n8n shows an invalid-parameter warning on import.
    assertValidParameters(videoNode!);

    // The templates must be wired: trigger -> Video Maker -> Write Binary File.
    const triggerNames = workflow.nodes
      .filter((node) => node.type === 'n8n-nodes-base.manualTrigger')
      .map((node) => node.name);
    expect(triggerNames.length).toBeGreaterThan(0);
    expect(workflow.connections[triggerNames[0]]).toBeDefined();
    expect(workflow.connections['Video Maker']).toBeDefined();
  });

  it.each(files)('%s has no unresolved placeholder values in required options', (_file) => {
    const workflow = loadWorkflow(_file);
    const videoNode = workflow.nodes.find(
      (node: WorkflowNode) => node.type === 'n8n-nodes-video-maker.videoMaker'
    ) as WorkflowNode;

    expect(videoNode.parameters.imagesSource).toBeTruthy();
    expect(videoNode.parameters.outputFormat).toBeTruthy();
    expect(videoNode.parameters.resolution).toBeTruthy();
    expect(videoNode.parameters.quality).toBeTruthy();
    expect(videoNode.parameters.defaultTransition).toBeTruthy();

    if (videoNode.parameters.imagesSource === 'url') {
      expect(videoNode.parameters.imageUrls).toMatch(/https?:\/\//);
    }
    if (videoNode.parameters.audioSource === 'url') {
      expect(videoNode.parameters.audioUrl).toMatch(/^https?:\/\//);
    }
  });

  it('covers distinct use cases instead of duplicated copies', () => {
    const signatures = files.map((file) => {
      const workflow = loadWorkflow(file);
      const node = workflow.nodes.find(
        (candidate: WorkflowNode) => candidate.type === 'n8n-nodes-video-maker.videoMaker'
      ) as WorkflowNode;
      return [
        node.parameters.imagesSource,
        node.parameters.audioSource,
        node.parameters.resolution,
        node.parameters.outputFormat,
        node.parameters.kenBurnsEnabled,
        node.parameters.watermarkEnabled,
        node.parameters.textOverlayEnabled,
      ].join('|');
    });

    expect(new Set(signatures).size).toBeGreaterThanOrEqual(3);
    expect(new Set(files.map((file) => loadWorkflow(file).name)).size).toBe(files.length);
  });
});
