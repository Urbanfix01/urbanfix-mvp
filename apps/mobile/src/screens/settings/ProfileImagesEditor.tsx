import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

const media = [
  { key: 'avatar_url', kind: 'avatar', title: 'Foto de perfil', name: 'foto de perfil', icon: 'person-outline' },
  { key: 'company_logo_url', kind: 'logo', title: 'Logo del negocio', name: 'logo', icon: 'business-outline' },
  { key: 'banner_url', kind: 'banner', title: 'Portada de la ficha', name: 'banner', icon: 'image-outline' },
] as const;

type ImageKey = typeof media[number]['key'];
type ImageKind = typeof media[number]['kind'];

export default function ProfileImagesEditor({ images, picking, disabled, onPick, onRemove }: {
  images: Record<ImageKey, string | null>;
  picking: ImageKind | null;
  disabled: boolean;
  onPick: (kind: ImageKind) => void;
  onRemove: (key: ImageKey) => void;
}) {
  const locked = disabled || picking !== null;
  return <View style={styles.card}>
    {media.map(({ key, kind, title, name, icon }, index) => {
      const uri = images[key];
      const busy = picking === kind;
      return <View key={key} style={[styles.row, index > 0 && styles.divider]}>
        <Pressable style={styles.main} accessibilityRole="button" accessibilityLabel={`Cambiar ${name}`}
          accessibilityState={{ disabled: locked, busy }} disabled={locked} onPress={() => onPick(kind)}>
          <View style={styles.thumbnail}>
            {uri
              ? <Image source={{ uri }} resizeMode={kind === 'logo' ? 'contain' : 'cover'} style={styles.image} />
              : <Ionicons name={icon} size={21} color={COLORS.brand} />}
          </View>
          <Text style={styles.title}>{title}</Text>
          {busy ? <ActivityIndicator size="small" color={COLORS.brand} />
            : <Text style={[styles.action, locked && styles.dim]}>{uri ? 'Cambiar' : 'Agregar'}</Text>}
        </Pressable>
        {uri ? <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${name}`}
          disabled={locked} onPress={() => onRemove(key)} style={[styles.remove, locked && styles.dim]}>
          <Ionicons name="trash-outline" size={18} color="#9A3412" />
        </Pressable> : null}
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: LAYOUT.cardRadius, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 },
  divider: { borderTopColor: COLORS.border, borderTopWidth: StyleSheet.hairlineWidth },
  main: { flex: 1, minWidth: 0, minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7 },
  thumbnail: { width: 42, height: 42, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.accentSoft },
  image: { width: '100%', height: '100%' },
  title: { flex: 1, color: COLORS.brand, fontSize: 13, lineHeight: 18, fontFamily: FONTS.subtitle },
  action: { color: COLORS.brand, backgroundColor: COLORS.accentSoft, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8, fontFamily: FONTS.subtitle, fontSize: 12 },
  remove: { width: LAYOUT.touchTarget, height: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.55 },
});
