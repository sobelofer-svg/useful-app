import { act, renderHook } from '@testing-library/react-native';

import { isValidYmd } from '@/lib/dates';

import { useDraftText } from '../useDraftText';

describe('useDraftText', () => {
  it('keeps a partial edit instead of resetting to the parent value', async () => {
    const onChange = jest.fn();
    const { result } = await renderHook(() => useDraftText('2025-03-04', isValidYmd, onChange));
    await act(async () => result.current[1](''));
    expect(result.current[0]).toBe('');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('passes complete values up', async () => {
    const onChange = jest.fn();
    const { result } = await renderHook(() => useDraftText('2025-03-04', isValidYmd, onChange));
    await act(async () => result.current[1]('2025-03-05'));
    expect(result.current[0]).toBe('2025-03-05');
    expect(onChange).toHaveBeenCalledWith('2025-03-05');
  });

  it('re-syncs when the parent value changes', async () => {
    const { result, rerender } = await renderHook(
      ({ v }: { v: string }) => useDraftText(v, isValidYmd, jest.fn()),
      { initialProps: { v: '2025-03-04' } },
    );
    await act(async () => result.current[1](''));
    await rerender({ v: '2025-04-01' });
    expect(result.current[0]).toBe('2025-04-01');
  });
});
