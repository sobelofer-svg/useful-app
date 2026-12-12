import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { colors } from '@/theme/tokens';

import { DeleteAllModal } from '../DeleteAllModal';
import { NotLegalAdvice } from '../NotLegalAdvice';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { TextField } from '../ui/TextField';

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('FieldError', () => {
  it('does not announce on Android (live region handles it)', async () => {
    const original = Platform.OS;
    Platform.OS = 'android';
    try {
      await render(
        <TextField label="Name" value="" onChangeText={() => {}} error="Enter a name" />,
      );
      expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
    } finally {
      Platform.OS = original;
    }
  });

  it('has a spoken label and announces the error once per message', async () => {
    const noop = () => {};
    const { rerender } = await render(<TextField label="Name" value="" onChangeText={noop} />);
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();

    await rerender(<TextField label="Name" value="" onChangeText={noop} error="Enter a name" />);
    expect(screen.getByLabelText('Error: Enter a name')).toBeTruthy();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Error: Enter a name');

    await rerender(<TextField label="Name" value="x" onChangeText={noop} error="Enter a name" />);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(1);
  });
});

describe('TextField', () => {
  it('uses inputBorder for the outline and exposes disabled state and helper as hint', async () => {
    await render(
      <TextField label="Minutes" value="" onChangeText={() => {}} editable={false} helper="Help" />,
    );
    const input = screen.getByLabelText('Minutes');
    expect(input.props.accessibilityState).toEqual({ disabled: true });
    expect(input.props.accessibilityHint).toBe('Help');
    expect(input).toHaveStyle({ borderColor: colors.light.inputBorder });
  });
});

describe('DeleteAllModal', () => {
  it('scrolls, keeps taps working with the keyboard open, and has a header', async () => {
    const onConfirm = jest.fn();
    await render(<DeleteAllModal visible busy={false} onCancel={() => {}} onConfirm={onConfirm} />);
    expect(screen.getByTestId('delete-modal-scroll').props.keyboardShouldPersistTaps).toBe(
      'handled',
    );
    expect(screen.getByRole('header', { name: 'Delete all data?' })).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('delete-confirm-input'), 'DELETE');
    await fireEvent.press(screen.getByTestId('delete-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('Button pressed state', () => {
  it('uses primaryPressed text on a pressed secondary button', async () => {
    await render(<Button label="Go" variant="secondary" onPress={() => {}} testID="b" />);
    const label = () => screen.getByText('Go');
    expect(label()).toHaveStyle({ color: colors.light.primary });
    await act(async () => {
      fireEvent(screen.getByTestId('b'), 'responderGrant', { nativeEvent: {}, persist: () => {} });
    });
    expect(label()).toHaveStyle({ color: colors.light.primaryPressed });
  });
});

type Json = { props?: Record<string, unknown>; children?: (Json | string)[] | null };
const hasProp = (node: Json | string | null | undefined, key: string, value: unknown): boolean =>
  !!node &&
  typeof node !== 'string' &&
  (node.props?.[key] === value || !!node.children?.some((ch) => hasProp(ch, key, value)));

it('EmptyState hides its icon badge from assistive tech', async () => {
  await render(<EmptyState icon="document-text-outline" body="Nothing here" />);
  expect(screen.getByText('Nothing here')).toBeTruthy();
  expect(
    hasProp(screen.toJSON() as unknown as Json, 'importantForAccessibility', 'no-hide-descendants'),
  ).toBe(true);
});

it('NotLegalAdvice reads as one element', async () => {
  await render(<NotLegalAdvice />);
  expect(hasProp(screen.toJSON() as unknown as Json, 'accessible', true)).toBe(true);
});
