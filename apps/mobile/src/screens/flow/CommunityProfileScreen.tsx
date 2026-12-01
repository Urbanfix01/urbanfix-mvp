import React, { useMemo, useState } from 'react';
import { useBrandScrollProps } from '../../navigation/BrandScreenScroll';
import { ActivityIndicator, Alert, FlatList, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import ProfilePhoto from '../../components/molecules/ProfilePhoto';
import { HeaderIconButton, ScreenHeader } from '../../components/molecules/ScreenHeader';
import { useProfessionalIdentity } from '../../hooks/useProfessionalIdentity';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, Notice, ui } from '../../projects/ProjectUI';
import {
  readCommunityComments, readCommunityFeed, readCommunityProfile, type CommunityPost,
} from '../../services/communityProfile';
import { operationId } from '../../services/professionalOperationFields';
import { professionalSpecialties, publicProfileImage } from '../../services/professionalProfile';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { CommercialTabs, commercial } from '../operations/CommercialUI';
import { PUBLIC_WEB_URL } from '../../utils/config';

const dateFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
const formatDate = (value: string) => Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : '';
const newestFirst = (a: CommunityPost, b: CommunityPost) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0);
const statusOf = (item: { published: boolean; status: string }) => item.published ? 'Publicado'
  : item.status === 'pending' ? 'En revisión' : item.status === 'rejected' ? 'No aprobado' : 'Sin publicar';
const filters = [
  { key: 'all', label: 'Todas' }, { key: 'published', label: 'Publicadas' },
  { key: 'pending', label: 'En revisión' }, { key: 'rejected', label: 'No aprobadas' },
] as const;
type Filter = typeof filters[number]['key'];

function PostCard({ item, owner, moderation = false, onAuthor }: {
  item: CommunityPost; owner: string; moderation?: boolean; onAuthor?: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [visibleComments, setVisibleComments] = useState(20);
  const online = !useSavedAccount();
  const comments = useQuery({
    queryKey: ['community', owner, 'comments', item.id],
    queryFn: ({ signal }) => readCommunityComments(owner, item.id, signal),
    enabled: expanded && online && item.published,
    retry: false,
  });
  const date = formatDate(item.date);
  const author = item.authorName || 'Miembro de UrbanFix';
  const images = item.media.filter(media => !media.video);
  const videos = item.media.filter(media => media.video);

  return <View style={[styles.card, styles.post]}>
    {onAuthor ? <Pressable accessibilityRole="button" accessibilityLabel={'Ver perfil de ' + author}
      style={commercial.row} onPress={() => onAuthor(item.authorId)}>
      <ProfilePhoto key={item.authorAvatar} uri={item.authorAvatar} name={author} compact />
      <View style={styles.identity}>
        <Text style={commercial.title} numberOfLines={2}>{author}</Text>
        {date ? <Text style={ui.muted}>{date}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={COLORS.brand} />
    </Pressable> : <View style={styles.postMeta}>
      {moderation ? <Text style={[styles.status, item.published && styles.published,
        item.status === 'rejected' && styles.rejected]}>{statusOf(item)}</Text> : null}
      {date ? <Text style={ui.muted}>{date}</Text> : null}
    </View>}
    {item.title ? <Text accessibilityRole="header" style={styles.postTitle}>{item.title}</Text> : null}
    {item.category ? <Text style={ui.muted}>{item.category}</Text> : null}
    <Text style={ui.text}>{item.body}</Text>
    {images.length > 0 ? <View style={styles.photos}>
      {images.map((media, index) => <Image key={`${media.uri}:${index}`} source={{ uri: media.uri }}
        style={[styles.postPhoto, images.length === 1 && styles.singlePhoto]} resizeMode="cover"
        accessible accessibilityLabel={media.alt || 'Foto de la publicación'} />)}
    </View> : null}
    {videos.map((media, index) => <Action key={`${media.uri}:${index}`} icon="play-circle-outline"
      title={videos.length > 1 ? `Abrir video ${index + 1}` : 'Abrir video adjunto'} onPress={() => {
        void Linking.openURL(media.uri).catch(() => Alert.alert('Video no disponible', 'Volvé a intentar más tarde.'));
      }} />)}
    {item.published ? <View style={styles.reactions}>
      <Ionicons name="heart-outline" size={16} color={COLORS.brand} />
      <Text style={ui.muted}>{item.reactions} {item.reactions === 1 ? 'reacción' : 'reacciones'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={(expanded ? 'Ocultar comentarios de ' : 'Ver comentarios de ') + (item.title || author)}
        accessibilityState={{ expanded }} style={styles.commentButton} onPress={() => setExpanded(value => !value)}>
        <Ionicons name="chatbubble-outline" size={16} color={COLORS.brand} />
        <Text style={ui.text}>{item.comments} {item.comments === 1 ? 'comentario' : 'comentarios'}</Text>
      </Pressable>
    </View> : null}
    {expanded && item.published && <View style={styles.discussion}>
      {!online ? <Text style={ui.muted}>Conectate para ver los comentarios.</Text>
        : comments.isPending ? <ActivityIndicator accessibilityLabel="Cargando comentarios" />
          : comments.isError ? <Action title="Reintentar comentarios" onPress={() => void comments.refetch()} />
            : comments.data.length === 0 ? <Text style={ui.muted}>Todavía no hay comentarios.</Text>
              : comments.data.slice(0, visibleComments).map(comment => <View style={styles.comment} key={comment.id}>
                <Text style={styles.commentName}>{comment.authorName || 'Miembro de UrbanFix'}</Text>
                {!comment.published && <Text style={ui.muted}>{statusOf(comment)}</Text>}
                <Text style={ui.text}>{comment.body}</Text>
              </View>)}
      {online && !comments.isError && (comments.data?.length ?? 0) > visibleComments &&
        <Action title="Ver más comentarios" onPress={() => setVisibleComments(value => value + 20)} />}
    </View>}
    {moderation ? <Notice text={item.moderationReason} /> : null}
  </View>;
}

function CommunityWebAction() {
  const [error, setError] = useState('');
  const online = !useSavedAccount();
  return <>
    <Action title="Abrir Comunidad en la web" icon="open-outline" disabled={!online} onPress={() => {
      setError('');
      void Linking.openURL(PUBLIC_WEB_URL + '/comunidad').catch(() => setError('No pudimos abrir Comunidad en el navegador.'));
    }} />
    <Notice text={error} />
  </>;
}

function CommunityEmpty({ online, loading, error, refresh, label }: {
  online: boolean; loading: boolean; error: boolean; refresh: () => void; label: string;
}) {
  return <View style={[styles.card, styles.empty]}>
    {!online ? <Text style={ui.text}>Conectate a Internet para consultar Comunidad.</Text>
      : loading ? <ActivityIndicator color={COLORS.primary} accessibilityLabel="Cargando publicaciones" />
        : error ? <>
          <Text accessibilityRole="alert" style={ui.text}>No pudimos cargar las publicaciones.</Text>
          <Action title="Volver a intentar" onPress={refresh} />
        </> : <Text style={ui.text}>{label}</Text>}
  </View>;
}

export function CommunityScreen() {
  const owner = useProjectOwner();
  return <CommunityFeed key={owner} owner={owner} />;
}

function CommunityFeed({ owner }: { owner: string }) {
  const brandScroll = useBrandScrollProps();
  const navigation = useNavigation<any>();
  const online = !useSavedAccount();
  const feed = useInfiniteQuery({
    queryKey: ['community', owner, 'feed'],
    queryFn: ({ signal, pageParam }) => readCommunityFeed(owner, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: page => page.next,
    enabled: online,
    retry: false,
  });
  const posts = useMemo(() => {
    const entries = new Map<string, CommunityPost>();
    for (const page of feed.data?.pages ?? []) {
      for (const post of page.posts) if (!entries.has(post.id)) entries.set(post.id, post);
    }
    return [...entries.values()].sort(newestFirst);
  }, [feed.data]);
  const refresh = () => { if (online) void feed.refetch(); };
  return <SafeAreaView edges={['bottom']} style={ui.root}>
    <ScreenHeader showBack rightAction={<HeaderIconButton name="refresh-outline" label="Actualizar Comunidad"
      disabled={!online || feed.isFetching} onPress={refresh} />} />
    <FlatList data={online ? posts : []} keyExtractor={item => item.id}
      renderItem={({ item }) => <PostCard item={item} owner={owner} onAuthor={authorId =>
        navigation.navigate('CommunityProfile', { authorId })} />}
      {...brandScroll({ contentContainerStyle: styles.content })}
      onRefresh={online ? refresh : undefined} refreshing={feed.isRefetching}
      ListHeaderComponent={<View style={styles.feedHeader}>
        <ScreenTitle title="Comunidad" />
        <Action title="Nueva publicación" primary icon="add-circle-outline" disabled={!online} onPress={() => navigation.navigate('CommunityPublish')} />
        <Action title="Mis publicaciones" icon="person-circle-outline" onPress={() => navigation.navigate('CommunityProfile')} />
        <CommunityWebAction />
        {feed.isRefetchError && posts.length > 0 &&
          <Notice text="No pudimos actualizar Comunidad. Se muestran las últimas publicaciones consultadas." />}
      </View>}
      ListEmptyComponent={<CommunityEmpty online={online} loading={feed.isPending} error={feed.isError}
        refresh={refresh} label="Todavía no hay publicaciones visibles." />}
      ListFooterComponent={online && feed.data ? <>
        {feed.isFetchNextPageError && <Notice text="No pudimos cargar más publicaciones. Podés reintentar." />}
        {feed.hasNextPage && <Action title="Cargar más publicaciones" busy={feed.isFetchingNextPage} disabled={feed.isFetching}
          onPress={() => void feed.fetchNextPage()} />}
      </> : null}
    />
  </SafeAreaView>;
}

export default function CommunityProfileScreen() {
  const owner = useProjectOwner();
  const route = useRoute<any>();
  const author = operationId(route.params?.authorId) ? route.params.authorId as string : owner;
  const submitted = author === owner && operationId(route.params?.submittedPostId) ? route.params.submittedPostId : '';
  return <CommunityProfile key={owner + ':' + author + ':' + submitted} owner={owner} author={author} />;
}

function CommunityProfile({ owner, author }: { owner: string; author: string }) {
  const brandScroll = useBrandScrollProps();
  const navigation = useNavigation<any>();
  const online = !useSavedAccount();
  const mine = owner === author;
  const [filter, setFilter] = useState<Filter>('all');
  const identity = useProfessionalIdentity(owner, online && mine);
  const community = useQuery({
    queryKey: ['community', owner, 'author', author],
    queryFn: ({ signal }) => readCommunityProfile(owner, author, signal),
    enabled: online,
    retry: false,
  });
  const name = (mine ? identity.data?.full_name?.trim() : '') || community.data?.name || '';
  const specialties = mine ? professionalSpecialties(identity.data?.specialties) : [];
  const avatar = (mine ? publicProfileImage(identity.data?.avatar_url) : null) || community.data?.avatar || null;
  const posts = online && !community.isError ? community.data?.posts ?? [] : [];
  const visible = filter === 'all' ? posts : posts.filter(item =>
    filter === 'published' ? item.published : !item.published && item.status === filter);
  const refresh = () => {
    if (!online) return;
    if (mine) void identity.refetch();
    void community.refetch();
  };

  return <SafeAreaView edges={['bottom']} style={ui.root}>
    <ScreenHeader showBack rightAction={
      <HeaderIconButton name="refresh-outline" label="Actualizar publicaciones" disabled={!online || community.isFetching} onPress={refresh} />
    } />
    <FlatList
      data={visible}
      keyExtractor={item => item.id}
      renderItem={({ item }) => <PostCard item={item} owner={owner} moderation={mine} />}
      {...brandScroll({ contentContainerStyle: styles.content })}
      onRefresh={online ? refresh : undefined}
      refreshing={community.isRefetching}
      ListHeaderComponent={<>
        <ScreenTitle title={mine ? 'Mi perfil en Comunidad' : 'Perfil de comunidad'} />
        {(mine || name) ? <View style={[styles.card, commercial.row]}>
          <ProfilePhoto key={avatar} uri={avatar} name={name} />
          <View style={styles.identity}>
            <Text accessibilityRole="header" style={ui.title}>{name || 'Mi perfil'}</Text>
            {specialties.length > 0 && <View style={styles.trades}>{specialties.map(trade =>
              <Text style={styles.trade} key={trade}>{trade}</Text>)}</View>}
          </View>
        </View> : null}
        {mine && <View style={styles.profileActions}>
          <Action title="Nueva publicación" primary icon="add-circle-outline" disabled={!online} onPress={() => navigation.navigate('CommunityPublish')} />
          <Action title="Ver Comunidad" icon="chatbubbles-outline" onPress={() => navigation.popTo('Community')} />
          <CommunityWebAction />
        </View>}
        <Text accessibilityRole="header" style={styles.heading}>{mine ? 'Mis publicaciones' : 'Publicaciones'}</Text>
        {mine && posts.length > 0 && <View style={styles.filters}>
          <CommercialTabs label="Estado de mis publicaciones" options={filters} value={filter} onChange={setFilter} />
        </View>}
      </>}
      ListEmptyComponent={<CommunityEmpty online={online} loading={community.isPending} error={community.isError}
        refresh={refresh} label={posts.length ? 'No hay publicaciones con este estado.' :
          mine ? 'Todavía no hiciste publicaciones en la comunidad.' : 'Este perfil todavía no tiene publicaciones públicas.'} />}
    />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  content: { padding: LAYOUT.pageInset, paddingBottom: LAYOUT.pageBottom },
  card: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.cardRadius, padding: 16 },
  identity: { flex: 1, minWidth: 0, gap: 3 },
  feedHeader: { marginBottom: 14, gap: 7 },
  profileActions: { marginTop: 10, gap: 7 },
  filters: { marginBottom: 12 },
  trades: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 5, rowGap: 5, marginTop: 5 },
  trade: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 11, borderRadius: 6,
    backgroundColor: COLORS.surfaceMuted, paddingVertical: 4, paddingHorizontal: 6 },
  heading: { fontFamily: FONTS.title, color: COLORS.text, fontSize: 18, marginTop: 18, marginBottom: 12 },
  post: { marginBottom: 12, gap: 8 },
  postMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  postTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 17, lineHeight: 23 },
  status: { color: COLORS.brand, backgroundColor: COLORS.accentSoft, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4, fontFamily: FONTS.subtitle, fontSize: 12 },
  published: { color: '#245746', backgroundColor: '#E5F3EC' },
  rejected: { color: '#842638', backgroundColor: '#FAE8EC' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  postPhoto: { width: '48%', aspectRatio: 4 / 3, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.surfaceMuted },
  singlePhoto: { width: '100%' },
  reactions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  commentButton: { minHeight: LAYOUT.touchTarget, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  discussion: { borderTopWidth: 1, borderColor: COLORS.border, paddingTop: 8, gap: 8 },
  comment: { backgroundColor: COLORS.surfaceMuted, borderRadius: LAYOUT.controlRadius, padding: 9, gap: 2 },
  commentName: { fontFamily: FONTS.subtitle, fontSize: 12, color: COLORS.brand },
  empty: { alignItems: 'center', gap: 10 },
});
