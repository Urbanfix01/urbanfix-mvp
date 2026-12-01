import React, { useState, useRef } from 'react';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, IconButton, ProjectHeader, Notice, ui } from '../../projects/ProjectUI';
import { clientOperations, CLIENT_STATES, type ClientRow } from '../../services/clientOperations';
import { ClientDocuments, ClientMessages, ClientPager, ClientRequestDetail, useClientResource } from './ClientWorkspacePanels';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { CommercialTabs, commercial } from '../operations/CommercialUI';
import { COLORS } from '../../utils/theme';

const filters=[['activas','Activas'],['quoted','Con propuestas'],['completed','Finalizadas'],['cancelled','Canceladas'],['todas','Todas']];
const sections = [{key:'requests',label:'Mis pedidos'},{key:'messages',label:'Mensajes'},{key:'documents',label:'Documentos'}] as const;
export default function ClientWorkspaceScreen() {
  const owner=useProjectOwner(),navigation=useNavigation<any>();
  const [section,setSection]=useState<typeof sections[number]['key']>('requests'),[filter,setFilter]=useState('activas'),[page,setPage]=useState(1),[selected,setSelected]=useState<{owner:string;id:string}|null>(null);
  const resource=useClientResource(`${owner}:requests:${filter}:${page}`,()=>clientOperations.requests(owner,filter,page));
  const focusedOwner=useRef('');
  useFocusEffect(React.useCallback(()=>{if(focusedOwner.current===owner)resource.refresh();else focusedOwner.current=owner},[owner]));
  return <View style={ui.root}><ProjectHeader action={section==='requests' ? <IconButton header name="refresh-outline" label="Actualizar solicitudes" disabled={resource.loading} onPress={resource.refresh}/> : undefined}/>
    <BrandScrollView contentContainerStyle={[ui.content,commercial.content]} keyboardShouldPersistTaps="handled">
    <ScreenTitle title="Solicitudes" />
    <CommercialTabs label="Tus solicitudes" options={sections} value={section} onChange={setSection} />
    {section==='requests'?<>
      <Action title="Publicar una solicitud" icon="add-circle-outline" primary onPress={()=>navigation.navigate('Publicar')}/>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {filters.map(([key,label])=><Action key={key} title={label} primary={filter===key} onPress={()=>{setPage(1);setFilter(key)}}/>)}</ScrollView>
      <Notice text={resource.error}/>
      {resource.loading?<ActivityIndicator/>:<>
        {!resource.data?.requests.length&&<Text style={ui.muted}>{resource.error?'Reintentá la consulta para ver tus solicitudes.':'No hay solicitudes en esta página.'}</Text>}
        {resource.data?.requests.map((row:ClientRow)=><Pressable key={row.id} accessibilityRole="button"
          accessibilityLabel={'Ver pedido ' + row.title} style={[commercial.surface, commercial.row]} onPress={()=>setSelected({owner,id:row.id})}>
          <View style={commercial.grow}><Text style={commercial.title}>{row.title}</Text><Text style={ui.muted}>{row.category} · {row.city}</Text>
            <Text style={ui.text}>{CLIENT_STATES[row.status]}</Text></View>
          <Ionicons name="chevron-forward" size={17} color={COLORS.brand}/>
        </Pressable>)}
        {resource.data && (page>1||resource.data.total>20) ? <ClientPager page={page} total={resource.data.total} change={setPage}/> : null}
      </>}
    </>:section==='messages'?<ClientMessages key={owner} owner={owner}/>:<ClientDocuments key={owner} owner={owner}/>}
  </BrandScrollView>{selected?.owner===owner&&<ClientRequestDetail key={`${owner}:${selected.id}`} owner={owner} id={selected.id} close={()=>{setSelected(null);resource.refresh()}}/>}</View>;
}
