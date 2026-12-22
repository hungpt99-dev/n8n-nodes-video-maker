import { isTransientError, withRetry } from '../lib/utils/retry';

describe('retry utils', () => {
  const noSleep = () => Promise.resolve();

  it('returns the result without retrying when the call succeeds', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    await expect(withRetry(fn, { retries: 3, delayMs: 10, sleep: noSleep })).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries transient failures until success', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(new Error('ETIMEDOUT'))
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue('ok');
    const onRetry = jest.fn();
    await expect(
      withRetry(fn, {
        retries: 3,
        delayMs: 10,
        sleep: noSleep,
        onRetry,
        shouldRetry: isTransientError,
      })
    ).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenLastCalledWith(expect.any(Error), 2, 20);
  });

  it('gives up after the configured number of retries', async () => {
    const fn = jest.fn().mockRejectedValue(new Error('ECONNRESET'));
    await expect(
      withRetry(fn, { retries: 2, delayMs: 10, sleep: noSleep, shouldRetry: isTransientError })
    ).rejects.toThrow('ECONNRESET');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not retry non-transient errors', async () => {
    const fn = jest.fn().mockRejectedValue(new Error('invalid input'));
    await expect(
      withRetry(fn, { retries: 5, delayMs: 10, sleep: noSleep, shouldRetry: isTransientError })
    ).rejects.toThrow('invalid input');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('classifies transient errors', () => {
    expect(isTransientError(new Error('Request timeout'))).toBe(true);
    expect(isTransientError(new Error('socket hang up'))).toBe(true);
    expect(isTransientError(new Error('HTTP 503'))).toBe(true);
    expect(isTransientError('ECONNREFUSED')).toBe(true);
    expect(isTransientError(new Error('bad file descriptor'))).toBe(false);
  });
});
