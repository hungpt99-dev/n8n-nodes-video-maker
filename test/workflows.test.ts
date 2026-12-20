import * as fs from 'fs';
import * as path from 'path';

const workflowsDir = path.join(__dirname, '..', 'workflows');

describe('workflow templates', () => {
  const files = fs.readdirSync(workflowsDir).filter((file) => file.endsWith('.json'));

  it('ships at least three importable templates', () => {
    expect(files.length).toBeGreaterThanOrEqual(3);
  });

  it.each(files)('%s is valid and contains a Video Maker node', (file) => {
    const workflow = JSON.parse(fs.readFileSync(path.join(workflowsDir, file), 'utf8'));
    expect(Array.isArray(workflow.nodes)).toBe(true);
    expect(workflow.nodes.length).toBeGreaterThanOrEqual(2);
    expect(workflow.connections).toBeDefined();

    const videoNode = workflow.nodes.find(
      (node: { type?: string; parameters?: Record<string, unknown> }) =>
        node.type === 'n8n-nodes-video-maker'
    );
    expect(videoNode).toBeDefined();
    expect(videoNode.typeVersion).toBe(1);
    expect(videoNode.parameters.imagesSource).toBeDefined();
    expect(videoNode.parameters.outputFormat).toBeDefined();
    expect(videoNode.parameters.resolution).toBeDefined();
    expect(videoNode.parameters.quality).toBeDefined();
  });
});
