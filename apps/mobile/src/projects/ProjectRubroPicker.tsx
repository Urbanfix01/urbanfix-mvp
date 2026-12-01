import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMasterItems } from '../hooks/useCatalog';
import { matchesRubroOption, rubroGroupDescription } from '../utils/rubros';
import { Action, Field, IconButton, Notice, TEAL, ui } from './ProjectUI';
import { projectTradeOptions, type ProjectTrade } from './projectWorkType';

export default function ProjectRubroPicker({ owner, selectedKey, onSelect, onClose }: {
  owner: string;
  selectedKey?: string;
  onSelect: (rubro: ProjectTrade) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const { data: items, isPending, isError, isFetching, refetch } = useMasterItems({ scope: { owner, countryCode: 'AR' } });
  const options = useMemo(() => items && projectTradeOptions(items), [items]);
  const filtered = (options ?? []).filter(option => matchesRubroOption(option.key, search));

  return <Modal transparent animationType="slide" visible onRequestClose={onClose}>
    <View style={ui.sheetBackdrop}>
      <SafeAreaView edges={['bottom']} accessibilityViewIsModal style={ui.sheet}>
        <View style={[ui.row, { justifyContent: 'space-between', marginBottom: 16 }]}>
          <Text accessibilityRole="header" style={[ui.heading, { marginBottom: 0 }]}>Elegir rubro</Text>
          <IconButton name="close" label="Cerrar rubros" onPress={onClose} />
        </View>
        <Field label="Buscar rubro" placeholder="Ej. gas, pluvial o jardín" value={search} onChangeText={setSearch} />
        {!options && isPending ? <ActivityIndicator accessibilityLabel="Cargando rubros" color={TEAL} /> : null}
        {!options && isError ? <>
          <Notice text="No pudimos cargar los rubros del catálogo." />
          <Action title="Reintentar carga de rubros" busy={isFetching} onPress={() => void refetch()} />
        </> : null}
        {options?.length === 0 ? <Text style={ui.muted}>El catálogo no tiene rubros disponibles.</Text> : null}
        {options?.length && !filtered.length ? <Text style={ui.muted}>No encontramos rubros para esa búsqueda.</Text> : null}
        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
          {filtered.map(option => {
            const description = rubroGroupDescription(option.key);
            return <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              accessibilityHint={description}
              accessibilityState={{ selected: selectedKey === option.key }}
              onPress={() => onSelect(option)}
              style={({ pressed }) => [ui.band, ui.row, { minHeight: 44, paddingVertical: 12 }, pressed && ui.pressed]}
            >
              <View style={{ flex: 1 }}>
                <Text style={ui.text}>{option.label}</Text>
                {description ? <Text style={ui.muted}>{description}</Text> : null}
              </View>
              <Ionicons name={selectedKey === option.key ? 'checkmark' : 'chevron-forward'} size={17} color={TEAL} />
            </Pressable>;
          })}
        </ScrollView>
      </SafeAreaView>
    </View>
  </Modal>;
}
