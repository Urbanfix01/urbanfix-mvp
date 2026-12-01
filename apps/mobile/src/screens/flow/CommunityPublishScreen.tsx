import React, { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View, type ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { randomUUID } from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import ProfilePhoto from '../../components/molecules/ProfilePhoto';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { useProfessionalIdentity } from '../../hooks/useProfessionalIdentity';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { confirmAction } from '../../navigation/confirmAction';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { Action, Field, IconButton, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { useProjectOwner } from '../../projects/ProjectSession';
import { clientReceipt } from '../../services/clientReceipts';
import {
  communityDraftError, communityPhotoLimit, communityPostTypes, prepareCommunityPost,
  submitCommunityPost, uploadCommunityPhotos, type CommunityDraft, type CommunitySubmission,
} from '../../services/communityPublishing';
import { PROFILE_IMAGE_LIMIT, publicProfileImage } from '../../services/professionalProfile';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { commercial } from '../operations/CommercialUI';

type Confirmation = Awaited<ReturnType<typeof submitCommunityPost>>;

export default function CommunityPublishScreen() {
  const owner = useProjectOwner();
  return <CommunityPublish key={owner} owner={owner} />;
}

function CommunityPublish({ owner }: { owner: string }) {
  const navigation = useNavigation<any>();
  const queries = useQueryClient();
  const saved = useSavedAccount();
  const identity = useProfessionalIdentity(owner, !saved);
  const receipt = clientReceipt(owner, 'community:new');
  const [draft, setDraft] = useState<CommunityDraft>(() => receipt.get()?.payload.draft ?? {
    id: randomUUID(), type: 'post', title: '', body: '', category: '', photos: [],
  });
  const [review, setReview] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<Confirmation>();
  const scroll = useRef<ScrollView>(null);
  const flight = useRef(false), mediaPicker = useRef(false), mounted = useRef(true), exitPrompt = useRef(false);
  const pending = receipt.get();
  const reviewing = review || !!pending;
  const type = communityPostTypes.find(option => option.key === draft.type)!;
  const authorName = identity.data?.business_name?.trim() || identity.data?.full_name?.trim() || '';
  const authorPhoto = publicProfileImage(identity.data?.company_logo_url || identity.data?.avatar_url);
  const dirty = !!(draft.title || draft.body || draft.category || draft.photos.length || draft.type !== 'post');
  const blocked = saved || busy || picking;
  const goTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const backToDraft = () => { setReview(false); setError(''); goTop(); };
  usePreventRemove(!confirmed && (busy || (!pending && (dirty || review))), ({ data }) => {
    if (flight.current) return;
    if (pending) { navigation.dispatch(data.action); return; }
    if (review) { backToDraft(); return; }
    if (exitPrompt.current) return;
    exitPrompt.current = true;
    confirmAction('Salir de la publicación', '¿Querés descartar el borrador?', () => {
      exitPrompt.current = false;
      navigation.dispatch(data.action);
    }, { label: 'Descartar borrador', cancel: () => { exitPrompt.current = false; }, destructive: true });
  });

  const edit = <Key extends keyof CommunityDraft>(key: Key, value: CommunityDraft[Key]) => {
    if (flight.current || pending || review || saved) return;
    setError('');
    setDraft(current => ({ ...current, [key]: value }));
  };

  const addPhotos = async () => {
    const available = communityPhotoLimit - draft.photos.length;
    if (blocked || mediaPicker.current || available <= 0) return;
    mediaPicker.current = true;
    setPicking(true);
    setError('');
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) throw new Error('Habilitá el acceso a la galería para agregar fotos.');
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: available, quality: 0.85,
      });
      if (!mounted.current || result.canceled) return;
      const selected = result.assets.slice(0, available);
      if (selected.some(photo => (photo.fileSize ?? 0) > PROFILE_IMAGE_LIMIT)) throw new Error('Cada foto puede pesar hasta 8 MB.');
      setConsent(false);
      setDraft(current => ({ ...current,
        photos: [...current.photos, ...selected.map(photo => ({ id: randomUUID(), uri: photo.uri }))],
      }));
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : 'No pudimos abrir la galería.');
    } finally {
      mediaPicker.current = false;
      if (mounted.current) setPicking(false);
    }
  };

  const preview = () => {
    const invalid = communityDraftError(draft);
    setError(invalid);
    if (!invalid) { setReview(true); setPickerOpen(false); goTop(); }
  };

  const publish = async () => {
    if (flight.current || saved || mediaPicker.current) return;
    const prior = receipt.get();
    if (!prior && draft.photos.length && !consent) return;
    const invalid = communityDraftError(draft);
    if (invalid) { setError(invalid); return; }
    flight.current = true;
    setBusy(true);
    setError('');
    try {
      let submission: CommunitySubmission;
      if (prior) {
        submission = prior.payload as CommunitySubmission;
      } else {
        await prepareCommunityPost(owner);
        const photos = await uploadCommunityPhotos(owner, draft);
        if (!mounted.current) return;
        submission = { draft, photos };
      }
      const result = await receipt.send(submission, (_id, original) => submitCommunityPost(owner, original as CommunitySubmission));
      void queries.invalidateQueries({ queryKey: ['community', owner] });
      if (mounted.current) { setConfirmed(result); goTop(); }
    } catch (failure) {
      const rejected = receipt.get();
      // A validation rejection can be corrected. An interrupted send keeps the original receipt.
      if (rejected && failure instanceof Error && 'status' in failure && failure.status === 400) receipt.discard(rejected.id);
      if (mounted.current) setError(failure instanceof Error && !(failure instanceof TypeError)
        ? failure.message : 'Se interrumpió el envío. Revisá tu conexión y volvé a intentar.');
    } finally {
      flight.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const photos = draft.photos.length > 0 && <View style={styles.photos}>
    {draft.photos.map((photo, index) => <View key={photo.id}
      style={[styles.photo, reviewing && draft.photos.length === 1 && styles.singlePhoto]}>
      <Image source={{ uri: photo.uri }} style={styles.image} resizeMode="cover" accessibilityLabel={`Foto ${index + 1}`} accessible />
      {!reviewing && <View style={styles.remove}>
        <IconButton name="close" label={`Quitar foto ${index + 1}`} disabled={blocked}
          onPress={() => edit('photos', draft.photos.filter(item => item.id !== photo.id))} />
      </View>}
    </View>)}
  </View>;

  return <SafeAreaView edges={['bottom', 'left', 'right']} style={ui.root}>
    <ProjectHeader back={() => navigation.goBack()} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={ui.root}>
      <BrandScrollView ref={scroll} contentContainerStyle={[ui.content, commercial.content]} keyboardShouldPersistTaps="handled">
        <ScreenTitle title={confirmed ? 'Publicación enviada' : reviewing ? 'Revisar publicación' : 'Nueva publicación'} />
        {confirmed ? <>
          <View style={[commercial.surface, styles.confirmed]}>
            <Ionicons name="checkmark-circle-outline" size={38} color={COLORS.brand} />
            <Text accessibilityRole="header" style={commercial.title}>
              {confirmed.published ? 'Publicada' : confirmed.status === 'rejected' ? 'No aprobada' : 'En revisión'}
            </Text>
            <Text style={ui.text}>{confirmed.published ? 'Tu publicación ya aparece en Comunidad.' :
              'Podés seguir el estado desde Mis publicaciones.'}</Text>
          </View>
          <Action title="Ver mis publicaciones" primary icon="arrow-forward-outline"
            onPress={() => navigation.popTo('CommunityProfile', { authorId: owner, submittedPostId: confirmed.id })} />
        </> : <>
          {saved && <Notice text="Conectate a Internet para enviar la publicación." />}
          {reviewing ? <>
            <View style={commercial.surface}>
              <View style={commercial.row}>
                <ProfilePhoto key={authorPhoto} uri={authorPhoto} name={authorName} compact />
                <View style={commercial.grow}>
                  <Text style={commercial.title}>{authorName || 'Tu publicación'}</Text>
                  <Text style={ui.muted}>{type.label}{draft.category.trim() ? ' · ' + draft.category.trim() : ''}</Text>
                </View>
              </View>
              {draft.title.trim() ? <Text accessibilityRole="header" style={commercial.title}>{draft.title.trim()}</Text> : null}
              <Text style={ui.text}>{draft.body.trim()}</Text>
              {photos}
            </View>
            {pending ? <Notice text="El envío quedó sin confirmar. Podés reintentar esta misma publicación." /> : <>
              <Text style={ui.muted}>Tu publicación aparecerá en Comunidad después de ser aprobada.</Text>
              {draft.photos.length > 0 && <Pressable accessibilityRole="checkbox"
                accessibilityLabel="Tengo permiso para compartir estas fotos"
                accessibilityState={{ checked: consent, disabled: blocked }} disabled={blocked}
                onPress={() => setConsent(value => !value)} style={styles.check}>
                <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={22} color={COLORS.brand} />
                <Text style={[ui.text, commercial.grow]}>Tengo permiso para compartir estas fotos públicamente.</Text>
              </Pressable>}
            </>}
            <Notice text={error} />
            <Action title={pending ? 'Reintentar envío' : 'Enviar a revisión'} primary icon="send-outline"
              disabled={blocked || (!pending && draft.photos.length > 0 && !consent)} busy={busy}
              onPress={() => void publish()} />
            {!pending && <Action title="Volver a editar" disabled={busy} onPress={backToDraft} />}
          </> : <>
            <View style={commercial.surface}>
              <Pressable style={[commercial.row, styles.typeControl]} accessibilityRole="button"
                accessibilityLabel="Tipo de publicación" accessibilityState={{ expanded: pickerOpen }}
                disabled={blocked} onPress={() => setPickerOpen(value => !value)}>
                <View style={commercial.grow}>
                  <Text style={ui.label}>Tipo de publicación</Text>
                  <Text style={commercial.title}>{type.label}</Text>
                </View>
                <Ionicons name={pickerOpen ? 'chevron-up' : 'chevron-down'} size={19} color={COLORS.brand} />
              </Pressable>
              {pickerOpen && <View accessibilityRole="radiogroup" accessibilityLabel="Tipos de publicación" style={styles.options}>
                {communityPostTypes.map(option => {
                  const selected = option.key === draft.type;
                  return <Pressable key={option.key} accessibilityRole="radio" accessibilityLabel={option.label}
                    accessibilityState={{ checked: selected }} disabled={blocked}
                    onPress={() => { edit('type', option.key); setPickerOpen(false); }} style={[styles.option, selected && styles.selected]}>
                    <Text style={[styles.optionText, selected && styles.selectedText]}>{option.label}</Text>
                  </Pressable>;
                })}
              </View>}
              <Field label={type.titleRequired ? 'Título' : 'Título (opcional)'} placeholder="Ej. Renovación de una cocina"
                value={draft.title} maxLength={180} editable={!blocked} onChangeText={value => edit('title', value)} />
              <Field label="Descripción" placeholder="Contá qué querés compartir" multiline maxLength={5000}
                value={draft.body} editable={!blocked} onChangeText={value => edit('body', value)} />
              <Field label="Rubro (opcional)" placeholder="Ej. Albañilería" value={draft.category} maxLength={120}
                editable={!blocked} onChangeText={value => edit('category', value)} />
            </View>
            <View style={commercial.surface}>
              <View style={commercial.row}>
                <Text accessibilityRole="header" style={commercial.title}>Fotos</Text>
                <Text style={ui.muted}>{draft.photos.length}/{communityPhotoLimit}</Text>
              </View>
              {photos}
              {draft.photos.length < communityPhotoLimit && <Action title="Agregar fotos" icon="images-outline"
                disabled={blocked} busy={picking} onPress={() => void addPhotos()} />}
            </View>
            <Notice text={error} />
            <Action title="Revisar publicación" primary icon="arrow-forward-outline" disabled={blocked} onPress={preview} />
          </>}
        </>}
      </BrandScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  typeControl: { minHeight: LAYOUT.touchTarget, paddingVertical: 6 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  option: { minHeight: LAYOUT.touchTarget, justifyContent: 'center', borderWidth: 1,
    borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card, paddingHorizontal: 10 },
  selected: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  optionText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13 },
  selectedText: { color: COLORS.white },
  photos: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  photo: { width: '48%', aspectRatio: 4 / 3, position: 'relative' },
  singlePhoto: { width: '100%' },
  image: { width: '100%', height: '100%', borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.surfaceMuted },
  remove: { position: 'absolute', top: 4, right: 4, borderRadius: LAYOUT.controlRadius },
  check: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  confirmed: { alignItems: 'center', padding: 18, gap: 10 },
});
