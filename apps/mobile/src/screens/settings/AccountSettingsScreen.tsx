import React from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { DirectoryGroup, DirectoryRow } from '../../projects/SettingsDirectory';
import { useUrbanFixBrowser } from '../../projects/useUrbanFixBrowser';
import { type MobileAudience } from '../../utils/audience';
import AccountAccess from './AccountAccess';

const legalLinks = [
  { title: 'Privacidad', icon: 'shield-checkmark-outline', path: '/privacidad' },
  { title: 'Términos', icon: 'document-text-outline', path: '/terminos' },
] as const;

const appVersion = Constants.expoConfig?.version || require('../../../app.json').expo.version;

export default function AccountSettingsScreen({ audience, requiredCompletion = false }: {
  audience: MobileAudience; requiredCompletion?: boolean;
}) {
  const owner = useProjectOwner();
  const navigation = useNavigation<any>();
  const { open, opening, error } = useUrbanFixBrowser();
  const showProfile = () => {
    if (audience === 'cliente') navigation.popTo('ClientMain', { screen: 'MiPerfil' });
    else navigation.navigate('Perfil', undefined, { pop: true });
  };

  return <SafeAreaView edges={[]} style={ui.root}>
    <ProjectHeader back={navigation.goBack} />
    <BrandScrollView contentContainerStyle={[ui.content, styles.content]}>
      <ScreenTitle title="Cuenta y seguridad" />
      {!requiredCompletion ? <>
        <DirectoryGroup title="Mi cuenta">
          <DirectoryRow title="Mi perfil" icon="person-circle-outline"
            subtitle={audience === 'tecnico' ? 'Datos profesionales y ficha pública' : 'Nombre y datos de contacto'}
            onPress={showProfile} />
          {audience === 'tecnico' && Platform.OS !== 'android' ? <DirectoryRow title="Planes y suscripción" icon="card-outline"
            subtitle="Plan actual, vigencia y movimientos" divider onPress={() => navigation.navigate('BillingAccount')} /> : null}
        </DirectoryGroup>
        <DirectoryGroup title="Configuración">
          <DirectoryRow title="Notificaciones" subtitle="Avisos de la cuenta y del dispositivo" icon="notifications-outline"
            onPress={() => navigation.navigate('Notificaciones')} />
          <DirectoryRow title="Preferencias"
            icon="options-outline" divider web disabled={!!opening} busy={opening === '/preferencias'}
            onPress={() => void open('/preferencias')} />
        </DirectoryGroup>
      </> : null}
      <DirectoryGroup title="Ayuda y privacidad">
        <DirectoryRow title="Soporte" icon="help-circle-outline" web disabled={!!opening}
          busy={opening === '/soporte'} onPress={() => void open('/soporte')} />
        {legalLinks.map(({ title, icon, path }) => <DirectoryRow key={title} title={title} icon={icon} web divider
          disabled={!!opening} onPress={() => void open(path)} />)}
      </DirectoryGroup>
      <Text style={ui.muted}>Los accesos marcados «Web» se abren en el navegador con su propia sesión.</Text>
      <Notice text={error} />
      <AccountAccess owner={owner} statusAction={
        <DirectoryRow title="Estado de mi solicitud de eliminación" icon="time-outline" web divider
          disabled={!!opening} onPress={() => void open('/preferencias')} />
      } />
      <Text style={[ui.muted, styles.version]}>UrbanFix {appVersion}</Text>
    </BrandScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({ content: { gap: 16 }, version: { textAlign: 'center' } });
