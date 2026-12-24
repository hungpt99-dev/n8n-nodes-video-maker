jest.mock('axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

import axios from 'axios';
import { ProgressWebhook } from '../lib/utils/progressWebhook';

const post = axios.post as jest.Mock;

describe('ProgressWebhook', () => {
  beforeEach(() => {
    post.mockReset();
    post.mockResolvedValue({ status: 200 });
  });

  it('posts the job id, percent and stage', async () => {
    const webhook = new ProgressWebhook({
      url: 'https://admin.example.com/progress',
      jobId: 'job-1',
    });
    await webhook.send(42, 'rendering');
    expect(post).toHaveBeenCalledWith(
      'https://admin.example.com/progress',
      expect.objectContaining({ jobId: 'job-1', percent: 42, stage: 'rendering' }),
      expect.objectContaining({ timeout: 5000 })
    );
  });

  it('clamps the percent to 0-100', async () => {
    const high = new ProgressWebhook({ url: 'https://admin.example.com/progress', jobId: 'job-1' });
    await high.send(140, 'rendering');
    expect(post.mock.calls[0][1].percent).toBe(100);
    const low = new ProgressWebhook({ url: 'https://admin.example.com/progress', jobId: 'job-1' });
    await low.send(-5, 'rendering');
    expect(post.mock.calls[1][1].percent).toBe(0);
  });

  it('throttles repeated updates but always sends final states', async () => {
    const webhook = new ProgressWebhook({
      url: 'https://admin.example.com/progress',
      jobId: 'job-1',
      minIntervalMs: 60_000,
    });
    await webhook.send(10, 'rendering');
    await webhook.send(20, 'rendering');
    expect(post).toHaveBeenCalledTimes(1);

    await webhook.send(100, 'completed');
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][1].stage).toBe('completed');
  });

  it('never fails the render when the webhook is unreachable', async () => {
    post.mockRejectedValue(new Error('ECONNREFUSED'));
    const webhook = new ProgressWebhook({
      url: 'https://admin.example.com/progress',
      jobId: 'job-1',
    });
    await expect(webhook.send(50, 'rendering')).resolves.toBeUndefined();
  });
});
