import { Alert } from 'react-native';

import { installWebAlert, webAlert, type BrowserDialogs } from '../webAlert';

const dialogs = (confirmResult = true) => {
  const d = {
    alert: jest.fn<void, [string]>(),
    confirm: jest.fn<boolean, [string]>(() => confirmResult),
  };
  return d as typeof d & BrowserDialogs;
};

describe('webAlert', () => {
  it('shows an info alert with title and message and runs the only button', () => {
    const d = dialogs();
    const ok = jest.fn();
    webAlert(d, 'Backup created', '2 photos were left out.', [{ text: 'OK', onPress: ok }]);
    expect(d.alert).toHaveBeenCalledWith('Backup created\n\n2 photos were left out.');
    expect(d.confirm).not.toHaveBeenCalled();
    expect(ok).toHaveBeenCalled();
  });

  it('shows just the title when there is no message or button', () => {
    const d = dialogs();
    webAlert(d, 'Could not open the link');
    expect(d.alert).toHaveBeenCalledWith('Could not open the link');
  });

  it('runs the action when the user confirms (Delete all data)', () => {
    const d = dialogs(true);
    const cancel = jest.fn();
    const go = jest.fn();
    webAlert(d, 'Delete all data?', 'This removes everything.', [
      { text: 'Cancel', style: 'cancel', onPress: cancel },
      { text: 'Continue', style: 'destructive', onPress: go },
    ]);
    expect(d.confirm).toHaveBeenCalledWith('Delete all data?\n\nThis removes everything.');
    expect(go).toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('runs cancel, or onDismiss when cancel has no handler, when the user declines', () => {
    const d = dialogs(false);
    const cancel = jest.fn();
    const go = jest.fn();
    webAlert(d, 'Replace?', 'm', [
      { text: 'Cancel', style: 'cancel', onPress: cancel },
      { text: 'Replace all data', style: 'destructive', onPress: go },
    ]);
    expect(cancel).toHaveBeenCalled();
    expect(go).not.toHaveBeenCalled();

    const dismiss = jest.fn();
    webAlert(
      d,
      'Discard changes?',
      undefined,
      [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', onPress: go },
      ],
      { onDismiss: dismiss },
    );
    expect(dismiss).toHaveBeenCalled();
    expect(go).not.toHaveBeenCalled();
  });
});

describe('installWebAlert', () => {
  it('leaves Alert.alert untouched on phones', () => {
    const original = Alert.alert;
    installWebAlert('ios');
    installWebAlert('android');
    expect(Alert.alert).toBe(original);
  });
});
