import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { DefaultTheme, NavigationContainer, StackActions, useNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { OfixLayoutProvider, renderOfixClientTabLayout, renderOfixProfessionalTabLayout, renderOfixStackLayout } from './OfixScreenLayout';
import { OfixChatProvider } from './OfixChatProvider';
import { FIRST_STEPS_VERSION, FirstStepsContext, firstStepsScope, rememberProfileSetup } from './firstSteps';
import { BrandHeaderRow, brandOverlay } from '../components/molecules/BrandHeaderRow';
import { useQueryClient } from '@tanstack/react-query';

import { supabase } from '../lib/supabase';
import { observeAppResume } from '../lib/authLifecycle';
import { COLORS, FONTS } from '../utils/theme';
import { claimAudienceSignIn, getStoredAudience, setStoredAudience } from '../utils/audience';
import { hasRequiredValue, isIosAdminAccount, isSavedShell, observeSession, resolveAccountShell, withStartupDeadline } from './accountBoot';
import { isConnectionFailure, ownedReadCache, sessionAllowsSavedRead } from '../offline/ownedReadCache';
import { SavedAccountContext } from '../offline/SavedAccountContext';
import type { AccountShell, SessionBoot } from './accountBoot';
import AppRecoveryScreen from './AppRecoveryScreen';
import useMobileLinks from './useMobileLinks';
import useMobileOAuth from './useMobileOAuth';
import SwipeableTabScreen from './SwipeableTabScreen';
import { ProfessionalTabBar, ProfessionalTabBarProvider } from './ProfessionalTabBar';
import { showLocalNotification } from '../utils/notifications';
import useDeviceNotifications from './useDeviceNotifications';
import ProjectsScreen from '../projects/ProjectsScreen';
import NewProjectScreen from '../projects/NewProjectScreen';
import ImportProjectScreen from '../projects/ImportProjectScreen';
import ProjectDetailScreen from '../projects/ProjectDetailScreen';
import ProjectLinkScreen from '../projects/ProjectLinkScreen';
import DesignWorkspaceScreen from '../design/DesignWorkspaceScreen';
import MoreScreen from '../projects/MoreScreen';
import { ProjectOwnerContext } from '../projects/ProjectSession';

// Auth
import LoginScreen from '../screens/auth/LoginScreen';

// Technician tabs
import JobsScreen from '../screens/tabs/JobsScreen';
import AgendaScreen from '../screens/tabs/AgendaScreen';
import MapScreen from '../screens/tabs/MapScreen';
import OperationalScreen from '../screens/tabs/OperationalScreen';
import CatalogScreen from '../screens/tabs/CatalogScreen';
import ProfileScreen from '../screens/tabs/ProfileScreen';
import NotificationsScreen from '../screens/tabs/NotificationsScreen';

// Technician flow
import QuoteEntryScreen from '../screens/flow/QuoteEntryScreen';
import RequestApplicationScreen from '../screens/flow/RequestApplicationScreen';
import ProfessionalWorkScreen from '../screens/operations/ProfessionalWorkScreen';
import CashScreen from '../screens/operations/CashScreen';
import ClientsScreen from '../screens/operations/ClientsScreen';
import FinanceScreen from '../screens/operations/FinanceScreen';
import { ClientMessagesScreen, ProfessionalMessagesScreen } from '../screens/operations/MessageWorkspace';
import JobDetailScreen from '../screens/flow/JobDetailScreen';
import HistoryScreen from '../screens/flow/HistoryScreen';
import MarcaScreen from '../screens/flow/MarcaScreen';
import TechnicianPublicProfileScreen from '../screens/flow/TechnicianPublicProfileScreen';
import CommunityProfileScreen, { CommunityScreen } from '../screens/flow/CommunityProfileScreen';
import CommunityPublishScreen from '../screens/flow/CommunityPublishScreen';
import CommunityChatsScreen from '../screens/flow/CommunityChatsScreen';

// Settings
import ItemDetailScreen from '../screens/tabs/ItemDetailScreen';
import EditProfileScreen from '../screens/settings/EditProfileScreen';
import AccountSettingsScreen from '../screens/settings/AccountSettingsScreen';
import BillingAccountScreen from '../screens/settings/BillingAccountScreen';
import IosAdminScreen from '../screens/settings/IosAdminScreen';
import SupportScreen from '../screens/settings/SupportScreen';

// Client tabs
import ClientRequestsScreen from '../screens/client/ClientRequestsScreen';
import ClientPublishScreen from '../screens/client/ClientPublishScreen';
import ClientMapScreen from '../screens/client/ClientMapScreen';
import ClientTechnicianProfileScreen from '../screens/client/ClientTechnicianProfileScreen';
import ClientProfileScreen from '../screens/client/ClientProfileScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const navigationTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: COLORS.brand, background: COLORS.background, card: COLORS.white, text: COLORS.text, border: COLORS.border } };

const withTabSwipe = (Component: React.ComponentType<any>) => {
  const Wrapped = (props: any) => (
    <SwipeableTabScreen>
      <Component {...props} />
    </SwipeableTabScreen>
  );
  return Wrapped;
};

const JobsScreenWithSwipe = withTabSwipe(JobsScreen);
const AgendaScreenWithSwipe = withTabSwipe(AgendaScreen);

const ClientRequestsScreenWithSwipe = withTabSwipe(ClientRequestsScreen);
const ClientPublishScreenWithSwipe = withTabSwipe(ClientPublishScreen);
const ClientProfileScreenWithSwipe = withTabSwipe(ClientProfileScreen);

function AccountLoadingScreen() {
  const progress = useRef(new Animated.Value(0.18)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: 1350,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(progress, {
          toValue: 0.18,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ])
    );

    animation.start();
    return () => animation.stop();
  }, [progress]);

  const progressWidth = progress.interpolate({
    inputRange: [0.18, 1],
    outputRange: ['18%', '100%'],
  });

  return (
    <LinearGradient colors={['#33003F', '#24002F', '#09000F']} style={styles.loadingRoot}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView edges={['top']} pointerEvents="box-none" style={brandOverlay}>
        <BrandHeaderRow heading="UrbanFix" onDark />
      </SafeAreaView>
      <View style={styles.loadingCard}>
        <Text style={styles.loadingLabel}>Preparando tu cuenta</Text>
        <View style={styles.loadingProgressTrack}>
          <Animated.View style={[styles.loadingProgressFill, { width: progressWidth }]} />
        </View>
      </View>
    </LinearGradient>
  );
}

const getTabIconName = (routeName: string, focused: boolean) => {
  if (routeName === 'Proyectos') return focused ? 'folder-open' : 'folder-open-outline';
  if (routeName === 'Más') return 'ellipsis-horizontal';
  if (routeName === 'Panel') return focused ? 'grid' : 'grid-outline';
  if (routeName === 'Agenda') return focused ? 'today' : 'today-outline';
  if (routeName === 'Operativo') return focused ? 'map' : 'map-outline';
  if (routeName === 'Mapa') return focused ? 'map' : 'map-outline';
  if (routeName === 'Catalogo') return focused ? 'book' : 'book-outline';
  if (routeName === 'Notificaciones') return focused ? 'notifications' : 'notifications-outline';
  if (routeName === 'Perfil') return focused ? 'person-circle' : 'person-circle-outline';

  if (routeName === 'Solicitudes') return focused ? 'briefcase' : 'briefcase-outline';
  if (routeName === 'Publicar') return focused ? 'add-circle' : 'add-circle-outline';
  if (routeName === 'MiPerfil') return focused ? 'person-circle' : 'person-circle-outline';

  return focused ? 'ellipse' : 'ellipse-outline';
};

const useClientTabScreenOptions = () => {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const barHeight = Math.ceil(70 + Math.max(0, fontScale - 1) * 32) + insets.bottom;

  return ({ route }: any) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarAllowFontScaling: true,
        tabBarLabelPosition: 'below-icon' as const,
        tabBarActiveTintColor: COLORS.brand,
        tabBarInactiveTintColor: COLORS.textSecondary,
        tabBarBackground: () => <View style={styles.tabBarBackground} />,
        tabBarStyle: {
          backgroundColor: COLORS.white,
          borderTopColor: COLORS.border,
          height: barHeight,
          paddingBottom: Math.max(8, insets.bottom),
          paddingTop: 8,
        },
        tabBarLabel: ({ color, children }: any) => <Text style={[styles.clientTabLabel, { color, textAlign: 'center', flexShrink: 1 }]}>{children}</Text>,
        tabBarIcon: ({ focused, color, size }: any) => (
          <Ionicons name={getTabIconName(route.name, focused) as any} size={size} color={color} />
        ),
  });
};

function TechTabs() {
  return (
    <ProfessionalTabBarProvider>
      <Tab.Navigator initialRouteName="Panel" backBehavior="history"
        screenLayout={renderOfixProfessionalTabLayout}
        screenOptions={{ headerShown: false, tabBarStyle: { position: 'absolute' } }}
        tabBar={renderProfessionalTabBar}>
        <Tab.Screen name="Panel" component={JobsScreenWithSwipe} options={{ title: 'Dashboard' }} />
        <Tab.Screen name="Proyectos" component={ProjectsScreen} />
        <Tab.Screen name="Agenda" component={AgendaScreenWithSwipe} options={{ title: 'Orden del día', tabBarAccessibilityLabel: 'Orden del día' }} />
        <Tab.Screen name="Operativo" component={OperationalScreen} options={{ title: 'Mapa operativo', tabBarAccessibilityLabel: 'Mapa operativo' }} />
        <Tab.Screen name="Más" component={MoreScreen} />
      </Tab.Navigator>
    </ProfessionalTabBarProvider>
  );
}

function renderProfessionalTabBar(props: React.ComponentProps<typeof ProfessionalTabBar>) {
  return <ProfessionalTabBar {...props} />;
}

function ClientTabs() {
  const screenOptions = useClientTabScreenOptions();

  return (
    <Tab.Navigator initialRouteName="MiPerfil" backBehavior="history" screenLayout={renderOfixClientTabLayout} screenOptions={screenOptions}>
      <Tab.Screen name="Solicitudes" component={ClientRequestsScreenWithSwipe} />
      <Tab.Screen name="Publicar" component={ClientPublishScreenWithSwipe} />
      <Tab.Screen name="Mapa" component={ClientMapScreen} />
      <Tab.Screen name="MiPerfil" component={ClientProfileScreenWithSwipe} options={{ title: 'Perfil' }} />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const queryClient = useQueryClient();
  const oauth = useMobileOAuth();
  const [auth, setAuth] = useState<SessionBoot>({ status: 'loading', session: null });
  const [shell, setShell] = useState<{ status: 'loading' | 'ready' | 'error'; value: AccountShell | null; saved?: boolean }>({ status: 'loading', value: null });
  const [bootAttempt, setBootAttempt] = useState(0);
  const [profileGateVersion, setProfileGateVersion] = useState(0);
  const [completedSetupScope, setCompletedSetupScope] = useState('');
  const previousSessionUserIdRef = useRef<string | null>(null);
  const session = auth.session;
  const adminSession = isIosAdminAccount(Platform.OS, session?.user);
  const shellMatches = Boolean(session?.user.id && shell.value?.owner === session.user.id);
  const audience = shellMatches ? shell.value!.audience : 'tecnico';
  const needsProfileCompletion = shellMatches && shell.value!.needsProfileCompletion;
  const navigationRef = useNavigationContainerRef<any>();
  const [navigationReady, setNavigationReady] = useState(false);
  const accountReady = !adminSession && auth.status === 'ready' && shell.status === 'ready' && shellMatches && !needsProfileCompletion && oauth.status !== 'processing';
  const setupScope = session?.user.id ? firstStepsScope(session.user.id, audience) : '';
  const showFirstSteps = accountReady && (
    session?.user.user_metadata?.mobile_onboarding_version === FIRST_STEPS_VERSION ||
    completedSetupScope === setupScope
  );
  const navigateLink = useCallback((name: string, params?: Record<string, unknown>) => {
    if (!navigationRef.isReady()) return;
    // A new intent must not change an open draft's country or reuse a catalog
    // whose user-selected filter no longer matches the incoming link.
    if (name === 'NewProject' || name === 'Catalogo') navigationRef.dispatch(StackActions.push(name, params));
    else navigationRef.navigate(name, params);
  }, [navigationRef]);
  const workspaceOwner = adminSession ? null : session?.user.id || null;
  const link = useMobileLinks({ owner: workspaceOwner, audience, ready: Boolean(accountReady && navigationReady), navigate: navigateLink });
  useDeviceNotifications({ owner: workspaceOwner, audience, ready: Boolean(accountReady && navigationReady), navigate: navigateLink });
  useEffect(() => { if (auth.status !== 'ready' || shell.status !== 'ready') setNavigationReady(false); }, [auth.status, shell.status]);

  useEffect(() => {
    return observeSession(supabase.auth, (state) => {
      const nextUserId = state.session?.user.id ?? null;
      const previousUserId = previousSessionUserIdRef.current;
      if (state.status === 'ready' && previousUserId && previousUserId !== nextUserId) {
        queryClient.clear();
        void ownedReadCache.clear(previousUserId).catch(() => undefined);
      }
      if (state.status === 'ready') previousSessionUserIdRef.current = nextUserId;
      if (state.event === 'USER_UPDATED') setProfileGateVersion(value => value + 1);
      setAuth(state);
    }, claimAudienceSignIn);
  }, [queryClient, bootAttempt]);

  useEffect(() => {
    if (auth.status !== 'ready' || !session?.user.id || adminSession) {
      setShell({ status: 'ready', value: null });
      return;
    }
    const controller = new AbortController();
    let active = true;
    const owner = session.user.id;
    // A retry must not unmount an open local editor or discard its form.
    setShell(previous => previous.value?.owner === owner && previous.status === 'ready' ? previous : { status: 'loading', value: null });
    void withStartupDeadline(async signal => {
      const [stored, response] = await Promise.all([
        getStoredAudience(owner),
        supabase.from('profiles').select('phone, city, business_name, access_granted').eq('id', owner).abortSignal(signal).maybeSingle(),
      ]);
      if (response.error) throw response.error;
      return resolveAccountShell(session, stored, response.data);
    }, { signal: controller.signal }).then(value => {
      if (!active || previousSessionUserIdRef.current !== owner) return;
      setShell({ status: 'ready', value });
      void setStoredAudience(value.audience, owner);
      void ownedReadCache.write({ owner, resource: 'account-shell', savedAt: Date.now(), data: value }).catch(() => undefined);
    }).catch(async failure => {
      if (!active || previousSessionUserIdRef.current !== owner) return;
      if (isConnectionFailure(failure) && sessionAllowsSavedRead(session, owner)) {
        const snapshot = await withStartupDeadline(() => ownedReadCache.read(owner, 'account-shell', isSavedShell), { signal: controller.signal }).catch(() => null);
        if (!active || previousSessionUserIdRef.current !== owner) return;
        if (snapshot && snapshot.data.owner === owner && !snapshot.data.needsProfileCompletion) {
          setShell({ status: 'ready', value: snapshot.data, saved: true });
          return;
        }
      } else {
        void ownedReadCache.clear(owner).catch(() => undefined);
      }
      if (active) setShell({ status: 'error', value: null });
    });
    return () => { active = false; controller.abort(); };
  }, [auth.status, session?.user.id, profileGateVersion, adminSession]);

  useEffect(() => {
    if (Platform.OS === 'web' || auth.status !== 'error' && shell.status !== 'error' && !shell.saved) return;
    return observeAppResume(AppState, () => {
      if (auth.status === 'error') setBootAttempt(value => value + 1);
      else if (auth.status === 'ready' && session?.user.id) setProfileGateVersion(value => value + 1);
    });
  }, [auth.status, shell.status, shell.saved, session?.user.id]);

  useEffect(() => {
    if (auth.status !== 'ready' || !session?.expires_at) return;
    const timer = setTimeout(() => setBootAttempt(value => value + 1), Math.max(0, session.expires_at * 1000 - Date.now()));
    return () => clearTimeout(timer);
  }, [auth.status, session?.user.id, session?.expires_at]);

  useEffect(() => {
    if (!session?.user || adminSession) return;

    const metadata = ((session.user as any)?.user_metadata || {}) as Record<string, unknown>;

    const seedProfileFromMetadata = async () => {
      const { data: existing, error: readError } = await supabase
        .from('profiles')
        .select('email, full_name, phone, city, business_name')
        .eq('id', session.user.id)
        .maybeSingle();
      if (readError) throw readError;
      if (!existing) return;

      const profileSeed: Record<string, unknown> = {};
      if (!hasRequiredValue(existing.email) && session.user.email) {
        profileSeed.email = session.user.email;
      }
      for (const field of ['full_name', 'phone', 'city', 'business_name'] as const) {
        if (!hasRequiredValue(existing[field]) && hasRequiredValue(metadata[field])) {
          profileSeed[field] = String(metadata[field]).trim();
        }
      }
      if (Object.keys(profileSeed).length === 0) return;

      const { error } = await supabase.from('profiles').update(profileSeed).eq('id', session.user.id);
      if (error) throw error;
    };

    seedProfileFromMetadata().catch(() => {
      console.warn('No se pudieron completar los datos del perfil al iniciar.');
    });
  }, [session?.user?.id, adminSession]);

  const refreshProfileGate = () => {
    setProfileGateVersion((current) => current + 1);
  };

  const finishRequiredProfile = () => {
    if (setupScope) {
      setCompletedSetupScope(setupScope);
      void rememberProfileSetup(setupScope).catch(() => {});
    }
    refreshProfileGate();
  };

  useEffect(() => {
    if (!session?.user || adminSession) return;

    let active = true;

    const channel = supabase
      .channel('notifications-local')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${session.user.id}` },
        (payload) => {
          const record = payload.new as { id?: string; user_id?: string; title?: string; body?: string; type?: string };
          if (active && record?.id && record.user_id === session.user.id && record.title && record.body) {
            const chat = record.type === 'community_message_received';
            void showLocalNotification(
              chat ? 'Mensaje de un colega' : 'UrbanFix',
              chat ? 'Abrí UrbanFix para ver la conversación.' : 'Tenés una novedad en tu cuenta. Abrí la app para verla.',
              () => active,
              { notification_id: record.id, user_id: session.user.id, ...(record.type ? { notification_type: record.type } : {}) },
            ).catch(() => undefined);
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id, adminSession]);

  if (oauth.status === 'processing' && !session) return <AccountLoadingScreen />;
  if (oauth.status === 'error' && !session) return <AppRecoveryScreen title="No pudimos completar el acceso con Google" message={oauth.message} onRetry={oauth.dismiss} />;
  if (auth.status === 'ready' && session && adminSession) {
    return <IosAdminScreen key={session.user.id} owner={session.user.id} email={session.user.email} sessionExpiry={session.expires_at} />;
  }
  if (auth.status === 'error' || shell.status === 'error') {
    return <AppRecoveryScreen title="No pudimos cargar tu cuenta" message="Revisá la conexión y volvé a intentar. Tus proyectos guardados se conservan." onRetry={() => setBootAttempt(value => value + 1)} />;
  }
  if (auth.status === 'loading' || session && (shell.status === 'loading' || !shellMatches)) {
    return <AccountLoadingScreen />;
  }

  let rootContent: React.ReactNode;

  if (!session) {
    rootContent = <Stack.Screen name="Auth" component={LoginScreen} options={{ animation: 'fade' }} />;
  } else if (needsProfileCompletion) {
    rootContent =
      audience === 'cliente' ? (
        <>
          <Stack.Screen name="ClientProfileRequired" options={{ animation: 'fade' }}>
            {(props) => (
              <ClientProfileScreen
                {...props}
                requiredCompletion
                onProfileUpdated={finishRequiredProfile}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="AccountSettings">
            {() => <AccountSettingsScreen audience="cliente" requiredCompletion />}
          </Stack.Screen>
        </>
      ) : (
        <Stack.Screen name="TechProfileRequired" options={{ animation: 'fade' }}>
          {(props) => (
            <ProfileScreen
              {...props}
              requiredCompletion
              onProfileUpdated={finishRequiredProfile}
            />
          )}
        </Stack.Screen>
      );
  } else if (audience === 'cliente') {
    rootContent = (
      <>
        <Stack.Screen name="ClientMain" component={ClientTabs} />
        <Stack.Screen name="AccountSettings">
          {() => <AccountSettingsScreen audience="cliente" />}
        </Stack.Screen>
        <Stack.Screen name="Community" component={CommunityScreen} />
        <Stack.Screen name="CommunityPublish" component={CommunityPublishScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="CommunityProfile" component={CommunityProfileScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="RequestMessages" component={ClientMessagesScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Notificaciones" component={NotificationsScreen} />
        <Stack.Screen
          name="ClientTechnicianProfile"
          component={ClientTechnicianProfileScreen}
          options={{ animation: 'slide_from_right' }}
        />
      </>
    );
  } else {
    rootContent = (
      <>
        <Stack.Screen name="Main" component={TechTabs} />
        <Stack.Screen name="NewProject" component={NewProjectScreen} />
        <Stack.Screen name="ImportProject" component={ImportProjectScreen} />
        <Stack.Screen name="ProjectDetail" component={ProjectDetailScreen} />
        <Stack.Screen name="ProjectLink" component={ProjectLinkScreen} />
        <Stack.Screen name="DesignWorkspace" component={DesignWorkspaceScreen} />
        <Stack.Screen name="Notificaciones">
          {() => <NotificationsScreen showCashReview />}
        </Stack.Screen>
        <Stack.Screen name="Perfil" component={ProfileScreen} />
        {Platform.OS !== 'android' ? <Stack.Screen name="BillingAccount" component={BillingAccountScreen} /> : null}
        <Stack.Screen name="AccountSettings">
          {() => <AccountSettingsScreen audience="tecnico" />}
        </Stack.Screen>
        <Stack.Screen name="Community">{() => <CommunityScreen professional />}</Stack.Screen>
        <Stack.Screen name="CommunityPublish" component={CommunityPublishScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="CommunityProfile" options={{ animation: 'slide_from_right' }}>
          {() => <CommunityProfileScreen professional />}
        </Stack.Screen>
        <Stack.Screen name="CommunityChats" component={CommunityChatsScreen} options={{ animation: 'slide_from_right' }} />

        <Stack.Screen name="Quotes" options={{ animation: 'slide_from_right' }}>
          {() => <JobsScreen quoteListOnly />}
        </Stack.Screen>
        <Stack.Screen name="JobConfig" component={QuoteEntryScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen
          name="RequestApplication"
          component={RequestApplicationScreen}
          options={{ animation: 'slide_from_right' }}
        />
        <Stack.Screen name="JobDetail" component={JobDetailScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ProfessionalWork" component={ProfessionalWorkScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="RequestMessages" component={ProfessionalMessagesScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="CashWorkspace" component={CashScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ProfessionalClients" component={ClientsScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="FinanceWorkspace" component={FinanceScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="History" component={HistoryScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Mapa" component={MapScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="Catalogo" component={CatalogScreen} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen
          name="TechnicianPublicProfile"
          component={TechnicianPublicProfileScreen}
          options={{ animation: 'slide_from_right' }}
        />

        <Stack.Screen name="ItemDetail" component={ItemDetailScreen} options={{ animation: 'slide_from_right' }} />

        <Stack.Screen
          name="EditProfile"
          component={EditProfileScreen}
          options={{ animation: 'slide_from_bottom' }}
        />

        <Stack.Screen
          name="MarcaScreen"
          component={MarcaScreen}
          options={{ headerShown: false, animation: 'slide_from_right' }}
        />

        <Stack.Screen name="Support" component={SupportScreen} options={{ animation: 'slide_from_right' }} />
      </>
    );
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: COLORS.background }}>
    <ProjectOwnerContext.Provider value={session?.user?.id || null}>
    <SavedAccountContext.Provider value={Boolean(shell.saved)}>
    {shell.saved ? <SafeAreaView edges={['top']} style={{ backgroundColor: COLORS.accentSoft }}><View style={{ padding: 12, backgroundColor: COLORS.accentSoft, flexDirection: 'row', gap: 8, alignItems: 'center' }}><Text accessibilityRole="alert" style={{ flex: 1, color: COLORS.text }}>Mostrando datos guardados. Conectate para actualizar y consultar lo que aún no descargaste.</Text><Pressable accessibilityRole="button" accessibilityLabel="Reintentar conexión de la cuenta" onPress={refreshProfileGate} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}><Text style={{ color: COLORS.brand }}>Reintentar</Text></Pressable></View></SafeAreaView> : null}
    {link.message ? <SafeAreaView edges={shell.saved ? [] : ['top']} style={{ backgroundColor: COLORS.accentSoft }}><View style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text accessibilityRole="alert" style={{ flex: 1, color: COLORS.text }}>{link.message}</Text><Pressable accessibilityRole="button" accessibilityLabel="Cerrar aviso del enlace" onPress={link.dismiss} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}><Ionicons name="close" size={22} color={COLORS.brand} /></Pressable></View></SafeAreaView> : null}
    <OfixLayoutProvider>
      <FirstStepsContext.Provider value={showFirstSteps}>
      <OfixChatProvider audience={session ? audience : 'cliente'} appActions={accountReady} onAction={action => {
        if (accountReady && navigationRef.isReady()) navigationRef.navigate(action.screen, action.params, { pop: true });
      }}>
        <NavigationContainer ref={navigationRef} theme={navigationTheme} onReady={() => setNavigationReady(true)}>
          <Stack.Navigator key={`${session?.user?.id || 'signed-out'}:${audience}`} screenLayout={renderOfixStackLayout} screenOptions={{ headerShown: false }}>
            {rootContent}
          </Stack.Navigator>
        </NavigationContainer>
      </OfixChatProvider>
      </FirstStepsContext.Provider>
    </OfixLayoutProvider>
    </SavedAccountContext.Provider>
    </ProjectOwnerContext.Provider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    overflow: 'hidden',
  },
  loadingCard: {
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 26,
  },
  loadingLabel: {
    marginTop: 10,
    color: 'rgba(255,255,255,0.78)',
    fontFamily: FONTS.subtitle,
    fontSize: 13,
  },
  loadingProgressTrack: {
    width: '100%',
    height: 9,
    borderRadius: 999,
    marginTop: 24,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  loadingProgressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOpacity: 0.8,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  tabBarBackground: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  techTabBarBackground: {
    flex: 1,
    backgroundColor: '#09111B',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    overflow: 'hidden',
  },
  techTabBarSheen: {
    position: 'absolute',
    top: 0,
    left: 18,
    right: 18,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  techTabBarGlowCenter: {
    position: 'absolute',
    top: -18,
    alignSelf: 'center',
    width: 138,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(243, 156, 18, 0.12)',
  },
  clientTabLabel: {
    fontFamily: FONTS.body,
    fontSize: 11,
    marginBottom: 2,
  },
  techTabItem: {
    paddingTop: 6,
  },
  primaryTabItem: {
    marginTop: -20,
  },
  primaryTabButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#09111B',
    shadowColor: '#020617',
    shadowOpacity: 0.34,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  primaryTabInnerRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  primaryTabButtonFocused: {
    backgroundColor: COLORS.primary,
  },
  primaryTabButtonIdle: {
    backgroundColor: '#F0A01E',
  },
  techTabIconSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  techTabIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  techTabIconWrapFocused: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  techTabDot: {
    width: 5,
    height: 5,
    borderRadius: 999,
    backgroundColor: 'transparent',
  },
  techTabDotFocused: {
    backgroundColor: COLORS.primary,
  },
});
