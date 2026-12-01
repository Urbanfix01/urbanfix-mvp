import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton, ui } from './ProjectUI';

export default function ProjectQuoteSheet({ title, close, busy, children }: {
  title: string; close: () => void; busy: boolean; children: React.ReactNode;
}) {
  return <Modal transparent visible animationType="slide" onRequestClose={() => { if (!busy) close(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={ui.sheetBackdrop}>
      <SafeAreaView edges={['bottom']} accessibilityViewIsModal style={[ui.sheet, { gap: 10 }]}>
        <View style={ui.row}>
          <Text accessibilityRole="header" style={[ui.heading, { flex: 1, marginBottom: 0 }]}>{title}</Text>
          <IconButton name="close" label="Cerrar" disabled={busy} onPress={close} />
        </View>
        {children}
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}
