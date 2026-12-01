import { Alert, Platform } from 'react-native';

export function confirmAction(title: string, message: string, accept: () => void, options: {
  label?: string; cancel?: () => void; destructive?: boolean;
} = {}) {
  if (Platform.OS === 'web') {
    if (window.confirm(title + '\n\n' + message)) return accept();
    return options.cancel?.();
  }
  Alert.alert(title, message, [
    { text: 'Volver', style: 'cancel', onPress: options.cancel },
    { text: options.label ?? 'Confirmar', style: options.destructive ? 'destructive' : 'default', onPress: accept },
  ], { cancelable: false });
}
