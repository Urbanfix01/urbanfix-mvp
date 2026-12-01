import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import ProfilePhoto from '../../components/molecules/ProfilePhoto';
import { DirectoryGroup, DirectoryRow } from '../../projects/SettingsDirectory';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';

export default function ProfileOverview({ name, business, avatar, specialties, area, phone, visibility, verified, onEdit }: {
  name: string;
  business: string;
  avatar: string | null;
  specialties: string[];
  area: string;
  phone: string;
  visibility: 'visible' | 'private' | 'unknown';
  verified: boolean;
  onEdit: () => void;
}) {
  const navigation = useNavigation<any>();
  const title = business || name || 'Mi perfil profesional';
  const detail = specialties.slice(0, 2).join(' · ');
  return <View style={styles.content}>
    <View style={styles.identity}>
      <View style={styles.identityRow}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver mi perfil en Comunidad"
          onPress={() => navigation.navigate('CommunityProfile')}>
          <ProfilePhoto key={avatar} uri={avatar} name={name || title} />
        </TouchableOpacity>
        <View style={styles.identityCopy}>
          <Text style={styles.name}>{title}</Text>
          {!!name && name !== title && <Text style={styles.secondary}>{name}</Text>}
          {!!detail && <Text style={styles.specialties}>{detail}{specialties.length > 2 ? ` +${specialties.length - 2}` : ''}</Text>}
        </View>
      </View>
      <View style={styles.details}>
        {!!area && <View style={styles.detailRow}><Ionicons name="location-outline" size={17} color={COLORS.brand} />
          <Text style={styles.secondary}>{area}</Text></View>}
        {!!phone && <View style={styles.detailRow}><Ionicons name="call-outline" size={16} color={COLORS.brand} />
          <Text style={styles.secondary}>{phone}</Text></View>}
        {verified && <View style={styles.detailRow}><Ionicons name="shield-checkmark-outline" size={17} color="#166534" />
          <Text style={styles.verified}>Profesional verificado</Text></View>}
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Editar perfil" onPress={onEdit} style={styles.edit}>
        <Ionicons name="create-outline" size={17} color={COLORS.text} />
        <Text style={FORM.buttonText}>Editar perfil</Text>
      </TouchableOpacity>
    </View>
    <DirectoryGroup title="Ficha y Comunidad">
      <DirectoryRow title={visibility === 'visible' ? 'Ver ficha pública' : 'Vista previa de la ficha'}
        subtitle={visibility === 'visible' ? 'Visible en la vidriera' : visibility === 'private' ? 'Ficha sin publicar' : undefined}
        icon="storefront-outline" onPress={() => navigation.navigate('TechnicianPublicProfile')} />
      <DirectoryRow title="Mis publicaciones" icon="chatbubbles-outline" divider onPress={() => navigation.navigate('CommunityProfile')} />
    </DirectoryGroup>
    <DirectoryGroup title="Configuración y cuenta">
      <DirectoryRow title="Cuenta y seguridad" subtitle="Avisos, preferencias y sesión" icon="settings-outline"
        onPress={() => navigation.navigate('AccountSettings', undefined, { pop: true })} />
    </DirectoryGroup>
    <DirectoryGroup title="Accesos profesionales">
      <DirectoryRow title="Catálogo de precios" icon="calculator-outline" onPress={() => navigation.navigate('Catalogo')} />
      <DirectoryRow title="Historial de trabajos" icon="document-text-outline" divider onPress={() => navigation.navigate('History')} />
      <DirectoryRow title="Soporte en la app" icon="chatbubble-ellipses-outline" divider onPress={() => navigation.navigate('Support')} />
    </DirectoryGroup>
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  identity: { padding: 15, gap: 13, borderRadius: LAYOUT.cardRadius, backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1 },
  identityRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  identityCopy: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 19 },
  secondary: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  specialties: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 19 },
  details: { gap: 6 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  verified: { color: '#166534', fontFamily: FONTS.subtitle, fontSize: 12 },
  edit: { ...FORM.button, flexDirection: 'row', gap: 7 },
});
