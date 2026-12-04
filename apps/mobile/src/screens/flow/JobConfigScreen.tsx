import React, { useEffect, useRef, useState } from 'react';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { 
  View, Text, StyleSheet, TouchableOpacity, 
  TextInput, KeyboardAvoidingView, Platform, Alert, ActivityIndicator, Switch,
  LayoutAnimation, UIManager, useWindowDimensions, Image
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { OfixBottomControls } from '../../navigation/OfixBottomControls';
import { useNavigation, usePreventRemove, useRoute } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics'; 
import * as ImagePicker from 'expo-image-picker';
import { randomUUID } from 'expo-crypto';

// --- COMPONENTES ---
import { ScreenHeader } from '../../components/molecules/ScreenHeader';
import ItemSelector, { type QuoteItemSelection } from '../../components/organisms/ItemSelector';
import { cagpLaborBudgetLine } from '../../services/cagpLaborReference';
import { SurfaceCalculator } from '../../components/organisms/SurfaceCalculator';
import { QuoteItemMeasurements, QuoteItemMeasurementEditor } from '../../components/organisms/QuoteItemMeasurements';
import { QuoteCommercialFields } from '../../components/organisms/QuoteCommercialFields';
import ServiceSelector from '../../components/organisms/ServiceSelector';
import { formatSurfaceArea } from '../../components/organisms/SurfaceMeasurements';
import { ItemSpecifications } from '../../components/molecules/ItemSpecifications';
// Asegúrate de que este import apunte a tu nuevo componente corregido
import { ClientAddressForm } from '../../components/molecules/ClientAddressForm'; 

// --- UTILS & HOOKS ---
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';
import { useJobCalculator } from '../../hooks/useJobCalculator';
import { supabase } from '../../lib/supabase';
import {
  formatMasterItemUnitLabel,
  formatMasterItemTechnicalNotes,
  inferCalculatorUnit,
} from '../../utils/masterItems';
import { submitOffer } from '../../api/marketplace';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { operationMoney } from '../../services/professionalOperationFields';
import type { SurfaceMeasurement } from '../../utils/surfaceMeasurements';
import { quoteValidityToIso, readQuoteCommercialTerms, writeQuoteCommercialTerms, type QuoteCommercialTerms } from '../../utils/quoteCommercialTerms';
import { useProjectOwner } from '../../projects/ProjectSession';
import type { ProjectQuoteContext } from '../../projects/projectQuote';
import type { ConstructionQuote } from '../../design/constructionQuote';
import { useQuoteAutosave } from '../../hooks/useQuoteAutosave';
import { quoteEditorDrafts, type QuoteEditorForm, type SavedQuoteEditorDraft } from '../../services/quoteEditorDrafts';
import { withStartupDeadline } from '../../navigation/accountBoot';
import { fetchOwnedQuote } from '../../offline/quoteReads';
import { applyQuoteTemplate, quoteEditorDiscount, quoteEditorItems, quoteTaxRate, type PreparedQuoteTemplate } from '../../utils/quoteReuse';

// Habilitar animaciones en Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const IS_WEB = Platform.OS === 'web';
const WEB_MAX_WIDTH = 960;
const WEB_WIDE_MAX_WIDTH = 1200;
const WEB_WIDE_BREAKPOINT = 1100;
const emptyCommercialTerms = readQuoteCommercialTerms();

type QuoteAttachmentItem = {
  id: string;
  name: string;
  url?: string;
  localUri?: string;
  isUploading?: boolean;
};

type OfferRequestPayload = {
  id: string;
  title?: string;
  city?: string;
  address?: string;
  location_lat?: number;
  location_lng?: number;
  my_eta_hours?: number | null;
  photo_urls?: string[];
};

type QuoteEditorParams = {
  blueprint?: any;
  quote?: any;
  offerRequest?: OfferRequestPayload;
  measurementItemId?: string;
  duplicateQuoteId?: string;
  projectQuote?: ProjectQuoteContext;
  constructionQuote?: ConstructionQuote;
};

export default function JobConfigScreen() {
  const owner = useProjectOwner();
  const route = useRoute();
  const params = route.params as QuoteEditorParams | undefined;
  const source = params?.quote?.id ?? params?.duplicateQuoteId ?? params?.offerRequest?.id ?? params?.blueprint?.id ?? params?.projectQuote?.projectKey ?? 'new';
  return <QuoteEditor key={`${owner}:${route.key}:${source}`} owner={owner} />;
}

function QuoteEditor({ owner }: { owner: string }) {
  const navigation = useNavigation<any>();
  const route = useRoute();
  const queryClient = useQueryClient();
  const { width: windowWidth } = useWindowDimensions();
  
  const params = route.params as QuoteEditorParams | undefined;
  const { blueprint, quote, offerRequest, duplicateQuoteId } = params || {};
  const projectQuote = !quote?.id && !offerRequest?.id && !duplicateQuoteId && !blueprint && params?.projectQuote?.owner === owner
    ? params.projectQuote : undefined;
  const constructionQuote = !quote?.id && !offerRequest?.id && !duplicateQuoteId && !blueprint
    && params?.constructionQuote?.owner === owner ? params.constructionQuote : undefined;
  const collectorDraft = constructionQuote?.draftScope?.startsWith('collector:') === true;
  const catalogEntry = projectQuote?.entry?.kind === 'catalog' ? projectQuote.entry : undefined;
  const calculatorUnit = projectQuote?.entry?.kind === 'calculator' ? projectQuote.entry.unit : undefined;
  const isWideLayout = IS_WEB && windowWidth >= WEB_WIDE_BREAKPOINT;
  const contentMaxWidth = IS_WEB ? (isWideLayout ? WEB_WIDE_MAX_WIDTH : WEB_MAX_WIDTH) : undefined;

  // --- LÓGICA DE NEGOCIO ---
  const { 
    items, setItems, addItem, removeItem, updateItemName, updateItemPrice, updateQuantity, updateSurfaceMeasurements,
    clientName, setClientName, clientAddress, setClientAddress,
    applyTax, setApplyTax, discount, setDiscount
  } = useJobCalculator([]);
  
  // --- ESTADOS LOCALES ---
  const [isSaving, setIsSaving] = useState(false); 
  const [isSelectorOpen, setSelectorOpen] = useState(Boolean(catalogEntry));
  const [focusedCatalogItem, setFocusedCatalogItem] = useState(catalogEntry?.itemId);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'labor' | 'material'>(collectorDraft ? 'material' : 'labor');
  const [location, setLocation] = useState({ lat: 0, lng: 0 }); 
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<QuoteAttachmentItem[]>([]);
  const [attachmentsUploading, setAttachmentsUploading] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [offerEtaHours, setOfferEtaHours] = useState('');
  const [taxRate, setTaxRate] = useState(0.21);
  const [titleField, setTitleField] = useState<{ scope: string; value: string; edited: boolean }>();
  const [showRequired, setShowRequired] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [projectQuoteId, setProjectQuoteId] = useState<string>();
  const [commercialFields, setCommercialFields] = useState<{
    key: string; initial: QuoteCommercialTerms; values: QuoteCommercialTerms;
  }>();
  const [measurementEdit, setMeasurementEdit] = useState<{ scope: string; itemId: string }>();
  const [formReady, setFormReady] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const [initialError, setInitialError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [conflict, setConflict] = useState<SavedQuoteEditorDraft>();
  const [attempt, setAttempt] = useState(0);
  const [formReset, setFormReset] = useState(0);
  const initialForm = useRef<{ baseline: string; form: QuoteEditorForm } | undefined>(undefined);
  const leavePending = useRef(false);
  const allowExit = useRef(false);
  
  const hasLoadedData = useRef<string | null>(null);
  const isEditMode = !!(quote && quote.id);
  const isOfferFlow = !!offerRequest?.id && !isEditMode;
  const canUploadAttachments = isEditMode && !!quote?.id;
  const initKey = isEditMode && quote?.id
    ? `quote:${quote.id}`
    : duplicateQuoteId
      ? `duplicate:${duplicateQuoteId}`
      : offerRequest?.id
        ? `offer:${offerRequest.id}`
        : blueprint?.id
          ? `blueprint:${blueprint.id}`
          : projectQuote ? `project:${projectQuote.tool}:${projectQuote.projectKey}` : `new:${route.key}`;
  const draftScope = constructionQuote?.draftScope ?? (
    isEditMode || isOfferFlow || duplicateQuoteId || projectQuote || blueprint?.id && blueprint.id !== 'custom' ? initKey : 'new'
  );
  const workTitle = titleField?.scope === initKey ? titleField.value : String(quote?.title ?? '');
  const savedCommercial = commercialFields?.key === initKey ? commercialFields : undefined;
  const commercial = savedCommercial?.values ?? emptyCommercialTerms;
  const commercialInitial = savedCommercial?.initial ?? emptyCommercialTerms;
  const form = { clientName, clientAddress, location, workTitle, items, priceDrafts, discount, applyTax, taxRate, commercial, offerEtaHours, projectQuoteId };
  const draft = useQuoteAutosave(owner, draftScope, form, formReady && !storageError);
  const terms = writeQuoteCommercialTerms(commercial);
  const termsChanged = terms !== writeQuoteCommercialTerms(commercialInitial);
  const validityChanged = commercial.validity !== commercialInitial.validity;
  const validUntil = quoteValidityToIso(commercial.validity);
  const commercialError = validityChanged && validUntil === undefined ? 'Ingresá una fecha válida en formato DD/MM/AAAA.'
    : termsChanged && terms.length > 2500 ? 'Acortá el detalle de las condiciones comerciales.' : '';
  const requestedMeasurementId = params?.measurementItemId;
  const measurementItem = measurementEdit?.scope === initKey
    ? items.find(item => item.id === measurementEdit.itemId) : undefined;
  const saveLabel = isOfferFlow ? 'Enviar presupuesto' : isEditMode ? 'Guardar cambios' : 'Guardar borrador';
  const missingDetail = !clientName.trim() ? 'Ingresá el nombre del cliente.'
    : !clientAddress?.trim() ? 'Ingresá la dirección de la obra.'
    : !items.length ? 'Agregá al menos una partida.'
    : '';

  usePreventRemove(isSaving || draft.status === 'saving' || draft.status === 'error', ({ data }) => {
    if (allowExit.current) { navigation.dispatch(data.action); return; }
    if (isSaving || leavePending.current) return;
    leavePending.current = true;
    void draft.flush().then(ok => {
      leavePending.current = false;
      const leave = () => navigation.dispatch(data.action);
      if (ok) { leave(); return; }
      const message = 'No se pudieron guardar los últimos cambios en este dispositivo. ¿Querés salir igual?';
      if (IS_WEB) {
        if (window.confirm(message)) leave();
      } else {
        Alert.alert('Cambios sin guardar', message, [
          { text: 'Seguir editando', style: 'cancel' },
          { text: 'Salir', style: 'destructive', onPress: leave },
        ]);
      }
    });
  });

  const applyForm = (value: QuoteEditorForm, initial: QuoteEditorForm) => {
    setClientName(value.clientName);
    setClientAddress(value.clientAddress);
    setLocation(value.location);
    setTitleField({ scope: initKey, value: value.workTitle, edited: value.workTitle !== initial.workTitle });
    setItems(value.items);
    setPriceDrafts(value.priceDrafts);
    setDiscount(value.discount);
    setApplyTax(value.applyTax);
    setTaxRate(value.taxRate ?? 0.21);
    setCommercialFields({ key: initKey, initial: initial.commercial, values: value.commercial });
    setOfferEtaHours(value.offerEtaHours);
    setProjectQuoteId(value.projectQuoteId ?? initial.projectQuoteId);
  };

  const chooseTemplate = (template: PreparedQuoteTemplate) => {
    const initial = initialForm.current?.form;
    if (!initial) return;
    const apply = () => {
      applyForm(applyQuoteTemplate(form, template), initial);
      setTemplateOpen(false);
    };
    const replacesEdits = items.length || workTitle.trim() || termsChanged || discount !== initial.discount || applyTax !== initial.applyTax;
    if (!replacesEdits) { apply(); return; }
    const message = 'La plantilla reemplaza el título, las partidas y las condiciones del borrador. Los datos del cliente se conservan.';
    if (IS_WEB) {
      if (window.confirm(message)) apply();
    } else {
      Alert.alert('Usar plantilla', message, [
        { text: 'Cancelar', style: 'cancel' }, { text: 'Usar plantilla', onPress: apply },
      ]);
    }
  };

  const restoreDraft = (entry: SavedQuoteEditorDraft) => {
    const initial = initialForm.current;
    if (!initial) return;
    const value = { ...entry.form, commercial: { ...entry.form.commercial, existingTerms: initial.form.commercial.existingTerms } };
    applyForm(value, initial.form);
    draft.start(initial.baseline, initial.form, entry.form, entry.baseline !== initial.baseline);
    setConflict(undefined);
    setRecovered(true);
    setFormReady(true);
  };

  const discardDraft = () => {
    const remove = async () => {
      const initial = initialForm.current;
      if (!initial) return;
      try {
        await draft.clear();
        applyForm(initial.form, initial.form);
        draft.start(initial.baseline, initial.form);
        setFormReset(value => value + 1);
        setAttachments(current => current.filter(item => item.url));
        setStorageError('');
        setConflict(undefined);
        setRecovered(false);
        setFormReady(true);
      } catch {
        setStorageError('No pudimos descartar la copia local. Volvé a intentar.');
      }
    };
    const message = 'Se perderán los cambios de esta copia local.';
    if (IS_WEB) {
      if (window.confirm(message)) void remove();
    } else {
      Alert.alert('Descartar borrador', message, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => void remove() },
      ]);
    }
  };

  // Load the form before accepting input so the saved copy cannot overwrite fresh typing.
  useEffect(() => {
    if (hasLoadedData.current === initKey) return;
    const controller = new AbortController();
    const options = { signal: controller.signal };
    setInitialError('');
    const initData = async () => {
      try {
        const local = quoteEditorDrafts.read(owner, draftScope).then(entry => ({ entry, error: '' }))
          .catch(() => ({ entry: null, error: 'No pudimos leer la copia local. Reintentá o descartala para continuar.' }));
        const profileResult = withStartupDeadline(signal => supabase.from('profiles')
          .select('default_discount').eq('id', owner).abortSignal(signal).single(), { ...options, timeout: 3000 })
          .then(({ data }) => Math.min(100, Math.max(0, Number(data?.default_discount || 0))) || 0)
          .catch(() => 0);
        let initial: QuoteEditorForm = {
          clientName: '', clientAddress: '', location: { lat: 0, lng: 0 }, workTitle: '',
          applyTax: false, discount: 0, items: [], priceDrafts: {}, commercial: emptyCommercialTerms, offerEtaHours: '',
        };
        let existingAttachments: QuoteAttachmentItem[] = [];
        let remoteRevision: unknown[] = [];

        if (isEditMode && quote?.id) {
          const [header, lineItems, media, defaultDiscount] = await Promise.all([
            withStartupDeadline(signal => supabase.from('quotes').select('*').eq('id', quote.id)
              .eq('user_id', owner).abortSignal(signal).single(), options),
            withStartupDeadline(signal => supabase.from('quote_items').select('*').eq('quote_id', quote.id).abortSignal(signal), options),
            withStartupDeadline(signal => supabase.from('quote_attachments').select('*').eq('quote_id', quote.id)
              .order('created_at', { ascending: false }).abortSignal(signal), options).catch(() => ({ data: null })),
            profileResult,
          ]);
          if (header.error || !header.data || lineItems.error) throw header.error || lineItems.error || new Error();
          const data = header.data;
          if (data.user_id !== owner) throw new Error('El presupuesto pertenece a otra cuenta.');
          const mappedItems = quoteEditorItems(lineItems.data || []);
          const rate = quoteTaxRate(data);
          initial = {
            ...initial, clientName: data.client_name || '', clientAddress: data.client_address || '',
            location: { lat: Number(data.location_lat) || 0, lng: Number(data.location_lng) || 0 },
            workTitle: data.title ?? '', applyTax: rate > 0, taxRate: rate || 0.21,
            discount: quoteEditorDiscount(data, mappedItems, defaultDiscount),
            commercial: readQuoteCommercialTerms(data.valid_until, data.terms ?? ''), items: mappedItems,
          };
          remoteRevision = [data.updated_at ?? null, data.status];
          existingAttachments = (media.data || []).map((item: any) => ({
            id: String(item.id), name: item.file_name || 'Imagen', url: item.file_url,
          }));
        } else if (duplicateQuoteId) {
          const source = await fetchOwnedQuote(owner, duplicateQuoteId, controller.signal);
          const copiedItems = quoteEditorItems(source.quote_items).map(({ metadata, ...item }) => item);
          const rate = quoteTaxRate(source);
          initial = {
            ...initial, clientName: source.client_name || '', clientAddress: source.client_address || '',
            location: { lat: Number(source.location_lat) || 0, lng: Number(source.location_lng) || 0 },
            workTitle: `${String(source.title || 'Presupuesto').slice(0, 150).trimEnd()} (copia)`,
            items: copiedItems, applyTax: rate > 0, taxRate: rate || 0.21,
            discount: quoteEditorDiscount(source, copiedItems), commercial: readQuoteCommercialTerms(null, source.terms ?? ''),
          };
        } else {
          initial.discount = await profileResult;
          if (offerRequest?.id) {
            const lat = Number(offerRequest.location_lat || 0);
            const lng = Number(offerRequest.location_lng || 0);
            initial.clientName = offerRequest.title || 'Cliente UrbanFix';
            initial.clientAddress = [offerRequest.address, offerRequest.city].filter(Boolean).join(', ');
            initial.location = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : initial.location;
            const eta = Number(offerRequest.my_eta_hours || 0);
            initial.offerEtaHours = eta > 0 ? String(Math.round(eta)) : '24';
          } else if (projectQuote) {
            initial.workTitle = projectQuote.title;
            initial.clientName = projectQuote.clientName;
            initial.clientAddress = projectQuote.address;
            initial.location = projectQuote.location;
          } else if (blueprint) {
            initial.items = (blueprint.blueprint_components || []).map((comp: any, index: number) => {
              const base = comp.master_items || {};
              const type = base.type || 'material';
              return {
                id: String(base.id || comp.item_id || 'blueprint-item-' + index),
                name: base.name || 'Item', price: Number(base.suggested_price || 0),
                quantity: Number(comp.quantity || 1), isActive: true, type, category: type,
                unit: inferCalculatorUnit(base), technicalNotes: formatMasterItemTechnicalNotes(base.technical_notes) || null,
                sourceRef: base.source_ref || null, masterItemId: base.id || null,
              };
            });
          }
        }
        const { entry, error } = await local;
        if (controller.signal.aborted) return;
        if (constructionQuote) {
          initial.workTitle = constructionQuote.title || initial.workTitle;
          initial.items = quoteEditorItems(constructionQuote.items);
          initial.commercial = readQuoteCommercialTerms(null, constructionQuote.notes);
        }
        if (projectQuote) initial.projectQuoteId = entry?.form.projectQuoteId ?? randomUUID();
        const baseline = isEditMode ? JSON.stringify([remoteRevision, initial]) : '';
        initialForm.current = { baseline, form: initial };
        hasLoadedData.current = initKey;
        setAttachments(existingAttachments);
        setStorageError(error);
        if (entry && entry.baseline !== baseline) {
          setConflict(entry);
          return;
        }
        applyForm(entry?.form ?? initial, initial);
        draft.start(baseline, initial, entry?.form);
        setRecovered(Boolean(entry));
        setFormReady(true);
      } catch {
        if (!controller.signal.aborted) setInitialError('No pudimos abrir el presupuesto. Revisá la conexión y reintentá.');
      }
    };
    void initData();
    return () => controller.abort();
  }, [initKey, draftScope, owner, attempt, quote?.id, blueprint, offerRequest, isEditMode, duplicateQuoteId, projectQuote, constructionQuote]);
  useEffect(() => {
    if (!requestedMeasurementId) return;
    const item = items.find(row => row.id === requestedMeasurementId && row.surfaceMeasurements);
    if (!item) return;
    setActiveCategory(item.type === 'material' ? 'material' : 'labor');
    setMeasurementEdit({ scope: initKey, itemId: item.id });
    navigation.setParams({ measurementItemId: undefined });
  }, [initKey, items, navigation, requestedMeasurementId]);

  // --- HANDLERS ---
  const handleSmartInteraction = (type: 'light' | 'medium' | 'heavy' = 'light') => {
    if (!IS_WEB) {
        if (type === 'light') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (type === 'medium') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        if (type === 'heavy') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const closeItemSelector = () => {
    setSelectorOpen(false);
    setFocusedCatalogItem(undefined);
  };

  const handleAddItem = (selection: QuoteItemSelection, surfaceMeasurements?: SurfaceMeasurement[]) => {
    handleSmartInteraction('medium');
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (selection.source === 'cagp') {
      addItem(cagpLaborBudgetLine(selection.item));
      closeItemSelector();
      return;
    }
    const reference = selection.source === 'catalog' ? selection.item : selection.reference;
    const catalogFields = reference ? {
      ...('materialReference' in reference ? {} : { id: reference.id, masterItemId: reference.id }),
      unit: reference.unit || inferCalculatorUnit(reference) || null,
      technicalNotes: formatMasterItemTechnicalNotes(reference.technical_notes) || null,
      sourceRef: reference.source_ref || null,
    } : { sourceRef: 'Manual' };
    const classification = { category: activeCategory, type: activeCategory, ...catalogFields };
    if (selection.source === 'manual') {
      addItem({
        ...classification,
        name: selection.name,
        quantity: selection.quantity,
        price: selection.price,
        surfaceMeasurements,
      });
    } else {
      const item = selection.item;
      addItem({
        ...classification,
        name: item.name,
        price: Number(item.suggested_price),
      });
    }
    closeItemSelector();
  };

  const handleUpdateQty = (id: string, delta: number) => {
    handleSmartInteraction('light');
    updateQuantity(id, delta);
  };

  const handleRemoveItem = (id: string) => {
    handleSmartInteraction('medium');
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    removeItem(id);
    setPriceDrafts((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const parseNumber = (value: string) => {
    const trimmed = value.replace(/\s+/g, '').trim();
    if (!trimmed) return 0;

    const hasComma = trimmed.includes(',');
    const hasDot = trimmed.includes('.');
    let normalized = trimmed;

    if (hasComma && hasDot) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else if (hasComma) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else if (hasDot) {
      const parts = normalized.split('.');
      if (parts.length > 2) {
        normalized = parts.join('');
      } else if (parts.length === 2 && parts[1].length === 3) {
        normalized = parts.join('');
      }
    }

    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const toNumber = (value: unknown) => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (typeof value === 'string') return parseNumber(value);
    return 0;
  };
  const sanitizeNumeric = (value: unknown) => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (typeof value === 'string') {
      const cleaned = value.replace(/[^\d,.-]/g, '');
      return parseNumber(cleaned);
    }
    return 0;
  };

  const updateAttachment = (id: string, patch: Partial<QuoteAttachmentItem>) => {
    setAttachments((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const buildAttachmentFilePath = (userId: string, quoteId: string, fileName: string) => {
    const cleanName = fileName.replace(/\s+/g, '_');
    return `${userId}/quotes/${quoteId}/${Date.now()}_${cleanName}`;
  };

  const uploadAttachmentItems = async (
    quoteId: string,
    userId: string,
    items: QuoteAttachmentItem[]
  ) => {
    if (!items.length) return true;

    setAttachmentsUploading(true);
    try {
      for (const item of items) {
        if (!item.localUri) continue;
        updateAttachment(item.id, { isUploading: true });

        const response = await fetch(item.localUri);
        const blob = await response.blob();
        const fileName = item.name || `imagen_${Date.now()}.jpg`;
        const filePath = buildAttachmentFilePath(userId, quoteId, fileName);
        const contentType = blob.type || 'image/jpeg';

        const { error: uploadError } = await supabase.storage
          .from('urbanfix-assets')
          .upload(filePath, blob, {
            contentType,
            upsert: true,
          });

        if (uploadError) throw uploadError;

        const { data } = supabase.storage.from('urbanfix-assets').getPublicUrl(filePath);
        const publicUrl = data.publicUrl;

        const { error: insertError } = await supabase.from('quote_attachments').insert({
          quote_id: quoteId,
          user_id: userId,
          file_url: publicUrl,
          file_name: fileName,
          file_type: contentType,
          file_size: blob.size || null,
        });

        if (insertError) throw insertError;

        updateAttachment(item.id, { url: publicUrl, isUploading: false });
      }
      return true;
    } catch (error) {
      console.error('Error subiendo adjuntos:', error);
      Alert.alert('Error', 'No pudimos subir las imagenes.');
      return false;
    } finally {
      setAttachmentsUploading(false);
    }
  };

  const handlePickAttachments = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso denegado', 'Necesitamos acceso a la galeria.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.7,
    });

    if (result.canceled) return;
    const assets = result.assets || [];
    if (!assets.length) return;

    const stamp = Date.now();
    const drafts: QuoteAttachmentItem[] = assets.map((asset, index) => ({
      id: `local-${stamp}-${index}`,
      name: asset.fileName || `imagen_${stamp}_${index}.jpg`,
      localUri: asset.uri,
      isUploading: canUploadAttachments,
    }));

    setAttachments((prev) => [...drafts, ...prev]);

    if (canUploadAttachments && quote?.id) {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        Alert.alert('Sesion expirada', 'Vuelve a iniciar sesion.');
        setAttachments((prev) =>
          prev.map((item) => (drafts.some((draft) => draft.id === item.id) ? { ...item, isUploading: false } : item))
        );
        return;
      }
      await uploadAttachmentItems(quote.id, user.id, drafts);
    }
  };

  const handleSave = async () => {
      if (!formReady || isSaving) return;
      setSaveError('');
      if (isEditMode && hasLoadedData.current !== initKey) {
        Alert.alert('Cargá el presupuesto completo', 'Volvé al detalle y abrí el presupuesto de nuevo antes de guardar.');
        return;
      }
      if (missingDetail || commercialError) {
        setShowRequired(true);
        return;
      }
      if (constructionQuote && normalizedItems.some(item => item.isActive && item.price <= 0)) {
        setSaveError('Completá los precios de las partidas del cómputo antes de guardar.');
        return;
      }
      setShowRequired(false);
      if (isOfferFlow) {
        const etaValue = Math.max(1, Math.round(parseNumber(offerEtaHours)));
        if (!Number.isFinite(etaValue) || etaValue <= 0) {
          return Alert.alert("Falta información", "Ingresa un tiempo estimado en horas.");
        }
      }

      try {
        setIsSaving(true);
        const draftSaved = await draft.flush();
        if (projectQuote && (!draftSaved || !projectQuoteId)) throw new Error('No se pudo guardar el borrador local. Reintentá antes de continuar.');
        const { data: { user } } = await supabase.auth.getUser();
        if (user?.id !== owner) throw new Error("La sesión cambió. Volvé a iniciar sesión.");

        const isRequestLinkColumnError = (error: unknown) => {
          const message = String((error as any)?.message || '').toLowerCase();
          return message.includes('client_request_id') || message.includes('client_request_match_id');
        };

        // Datos listos para guardar
        const titleUpdated = !isOfferFlow && (!isEditMode || titleField?.scope === initKey && titleField.edited);
        const trimmedTitle = workTitle.trim();
        const quoteData = {
            ...(titleUpdated && (isEditMode || trimmedTitle) ? { title: trimmedTitle } : {}),
            ...(validityChanged ? { valid_until: validUntil } : {}),
            ...(termsChanged || !isEditMode && terms ? { terms: terms || null } : {}),
            client_name: clientName,
            client_address: clientAddress,
            location_lat: location.lat || null,
            location_lng: location.lng || null,
            subtotal_amount: subtotal,
            discount_amount: discountAmount,
            tax_amount: taxAmount,
            total_amount: totalWithTax,
            discount_percent: discountPercent,
            tax_rate: applyTax ? taxRate : 0,
            status: quote?.status || 'draft',
            user_id: user.id,
            scheduled_date: params?.quote?.scheduled_date || null,
            client_request_id: offerRequest?.id || quote?.client_request_id || null,
            client_request_match_id: quote?.client_request_match_id || null,
        };

        const saveQuoteHeader = async (payload: Record<string, unknown>) => {
          if (isEditMode && quote?.id) {
            const { error } = await supabase.from('quotes').update(payload).eq('id', quote.id).eq('user_id', owner);
            if (error) throw error;
            const { error: deleteError } = await supabase.from('quote_items').delete().eq('quote_id', quote.id);
            if (deleteError) throw deleteError;
            return quote.id as string;
          }

          const { data: newQuote, error } = await supabase.from('quotes').insert(payload).select().single();
          if (error) throw error;
          return newQuote.id as string;
        };

        const itemsPayload = items.map((i, position) => ({
                description: i.name,
                position,
                item_type: i.type,
                unit: i.unit || 'unidad',
                technical_notes: i.technicalNotes || null,
                unit_price: i.price,
                quantity: i.quantity,
                metadata: {
                  ...i.metadata,
                  type: i.type,
                  category: i.category,
                  unit: i.unit || null,
                  technicalNotes: i.technicalNotes || null,
                  sourceRef: i.sourceRef || null,
                  masterItemId: i.masterItemId || null,
                  ...(i.surfaceMeasurements ? { surfaceMeasurements: i.surfaceMeasurements } : {}),
                }
        }));

        let targetId: string;
        if (projectQuote) {
          const { data, error } = await supabase.rpc('create_project_quote', {
            p_quote_id: projectQuoteId,
            p_country_code: projectQuote.countryCode,
            p_tool: projectQuote.tool,
            p_project_key: projectQuote.projectKey,
            p_quote: quoteData,
            p_items: itemsPayload,
          });
          if (error || data?.id !== projectQuoteId) {
            if (error?.code === 'PT402') throw error;
            throw new Error('No se confirmó el presupuesto del proyecto. Tu borrador sigue guardado. Podés reintentar.');
          }
          targetId = data.id;
        } else {
          try {
            targetId = await saveQuoteHeader(quoteData);
          } catch (headerError) {
            if (!isOfferFlow || !isRequestLinkColumnError(headerError)) throw headerError;
            const { client_request_id: _requestId, client_request_match_id: _matchId, ...legacyQuoteData } = quoteData;
            targetId = await saveQuoteHeader(legacyQuoteData);
          }
          if (itemsPayload.length) {
            const { error } = await supabase.from('quote_items').insert(itemsPayload.map(item => ({ ...item, quote_id: targetId })));
            if (error) throw error;
          }
        }

        const pendingAttachments = attachments.filter((item) => item.localUri && !item.url);
        if (pendingAttachments.length > 0 && targetId) {
          await uploadAttachmentItems(targetId, user.id, pendingAttachments);
        }

        try {
          await draft.clear();
        } catch {
          Alert.alert('Presupuesto guardado', 'La copia local todavía está en este dispositivo.');
        }
        allowExit.current = true;

        if (isOfferFlow && offerRequest?.id && targetId) {
          const etaHours = Math.max(1, Math.round(parseNumber(offerEtaHours)));

          const { error: sentError } = await supabase.rpc('update_quote_status', {
            quote_id: targetId,
            next_status: 'sent',
          });
          if (sentError) {
            await supabase.from('quotes').update({ status: 'sent' }).eq('id', targetId);
          }

          try {
            const payload = await submitOffer(offerRequest.id, totalWithTax, etaHours, targetId);

            if (targetId && payload?.match?.id) {
              await supabase
                .from('quotes')
                .update({
                  client_request_id: offerRequest.id,
                  client_request_match_id: payload.match.id,
                })
                .eq('id', targetId)
                .eq('user_id', user.id);
            }

            handleSmartInteraction('heavy');
            await queryClient.invalidateQueries({ queryKey: ['quotes-list'] });
            await queryClient.invalidateQueries({ queryKey: ['operativo-nearby-requests'] });

            Alert.alert(
              "Presupuesto enviado",
              payload?.message || "Tu presupuesto se envió al cliente correctamente.",
              [
                {
                  text: "Ver Operativo",
                  onPress: () => navigation.navigate('Main', { screen: 'Operativo' }),
                },
                {
                  text: "Ver presupuesto",
                  onPress: () => navigation.navigate('JobDetail', { jobId: targetId }),
                },
              ]
            );
            return;
          } catch (offerError: any) {
            await queryClient.invalidateQueries({ queryKey: ['quotes-list'] });
            Alert.alert(
              "Presupuesto guardado",
              offerError?.message
                ? `Se guardó el presupuesto, pero no pudimos enviarlo: ${offerError.message}`
                : "Se guardó el presupuesto, pero no pudimos enviarlo al cliente.",
              [{ text: "Ver presupuesto", onPress: () => navigation.navigate('JobDetail', { jobId: targetId }) }]
            );
            return;
          }
        }

        handleSmartInteraction('heavy');
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['quotes-list'] }),
          queryClient.invalidateQueries({ queryKey: ['quote', targetId] }),
        ]);
        if (isEditMode) navigation.popTo('JobDetail', { jobId: targetId });
        else navigation.replace('JobDetail', { jobId: targetId });

      } catch (e: any) {
        setSaveError(e?.message || 'No pudimos guardar el presupuesto. Volvé a intentar.');
      } finally {
        setIsSaving(false);
      }
  };

  // --- CÁLCULOS ---
  const normalizedItems = React.useMemo(
    () =>
      items.map((item) => {
        const itemId = item.id ? item.id.toString() : '';
        const hasDraft = itemId && Object.prototype.hasOwnProperty.call(priceDrafts, itemId);
        const draftValue = hasDraft ? priceDrafts[itemId] : '';
        const price = hasDraft ? sanitizeNumeric(draftValue) : sanitizeNumeric(item.price);
        const quantity = sanitizeNumeric(item.quantity);
        const rawType = item.type || item.category || 'labor';
        const type = typeof rawType === 'string' ? rawType.toLowerCase() : 'labor';

        return {
          ...item,
          price,
          quantity,
          isActive: item.isActive !== false,
          type,
          unit: item.unit || inferCalculatorUnit({
            name: item.name,
            technical_notes: item.technicalNotes,
            category: item.category,
            source_ref: item.sourceRef,
          }),
          technicalNotes: item.technicalNotes || null,
        };
      }),
    [items, priceDrafts]
  );
  const activeItems = normalizedItems.filter((item) => item.isActive);
  const collectorPricesPending = collectorDraft && activeItems.some(item => item.price <= 0);
  const isMaterial = (type: string) => type === 'material' || type === 'consumable';
  const laborItems = activeItems.filter((item) => !isMaterial(item.type));
  const materialItems = activeItems.filter((item) => isMaterial(item.type));
  const sumLineCents = (lines: typeof activeItems) =>
    lines.reduce((acc, item) => acc + Math.round(item.price * item.quantity * 100), 0);
  const laborCents = sumLineCents(laborItems);
  const materialCents = sumLineCents(materialItems);
  const subtotalCents = laborCents + materialCents;
  const discountPercent = Math.min(100, Math.max(0, discount));
  const discountCents = Math.round(subtotalCents * discountPercent / 100);
  const discountedCents = subtotalCents - discountCents;
  const taxCents = applyTax ? Math.round(discountedCents * taxRate) : 0;
  const laborTotal = laborCents / 100;
  const materialTotal = materialCents / 100;
  const subtotal = subtotalCents / 100;
  const discountAmount = discountCents / 100;
  const taxAmount = taxCents / 100;
  const totalWithTax = (discountedCents + taxCents) / 100;
  const laborCount = laborItems.length;
  const materialCount = materialItems.length;
  const renderItemList = (category: 'labor' | 'material') => {
    const filteredItems = normalizedItems.filter((item) => category === 'material' ? isMaterial(item.type) : item.type === 'labor');
    if (filteredItems.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Ionicons name={category === 'labor' ? 'hammer-outline' : 'cube-outline'} size={20} color={COLORS.textLight} />
          <Text style={styles.emptyText}>
            {category === 'labor' ? 'Sin partidas de mano de obra' : 'Sin partidas de materiales'}
          </Text>
        </View>
      );
    }

    return filteredItems.map((item, index) => {
      const itemId = item.id ? item.id.toString() : '';
      const itemName = item.name || '';
      const unit = item.surfaceMeasurements ? 'm²' : formatMasterItemUnitLabel(item.unit);
      const displayPrice = priceDrafts[itemId] ?? (item.price ? item.price.toString() : '');

      return (
        <View key={item.id || index} style={styles.itemCard}>
          <View style={styles.itemRow}>
            <Text style={styles.fieldLabel}>Descripción</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Quitar partida ${index + 1}`}
              onPress={() => handleRemoveItem(item.id)}
              style={styles.iconButton}
            >
              <Ionicons name="trash-outline" size={18} color="#A83E33" />
            </TouchableOpacity>
          </View>
          <TextInput
            style={styles.itemNameInput}
            accessibilityLabel={`Descripción de la partida ${index + 1}`}
            value={itemName}
            multiline
            placeholder="Nombre de la partida"
            placeholderTextColor={COLORS.textLight}
            onChangeText={(text) => { if (itemId) updateItemName(itemId, text); }}
          />
          <ItemSpecifications itemName={itemName} notes={item.technicalNotes} collapsible />
          {item.surfaceMeasurements ? (
            <QuoteItemMeasurements measurements={item.surfaceMeasurements} position={index + 1}
              onEdit={() => setMeasurementEdit({ scope: initKey, itemId })} />
          ) : null}
          <View style={styles.itemFields}>
            <View style={styles.quantityField}>
              <Text style={styles.fieldLabel}>{item.surfaceMeasurements ? 'Cantidad neta' : unit ? `Cantidad (${unit})` : 'Cantidad'}</Text>
              {item.surfaceMeasurements ? (
                <View style={[styles.quantityControls, styles.measuredQuantity]}>
                  <Text style={styles.qtyText} accessibilityLiveRegion="polite">{formatSurfaceArea(item.quantity)}</Text>
                </View>
              ) : <View style={styles.quantityControls}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Reducir cantidad de la partida ${index + 1}`}
                  style={styles.iconButton}
                  onPress={() => handleUpdateQty(item.id, -1)}
                >
                  <Ionicons name="remove" size={18} color={COLORS.secondary} />
                </TouchableOpacity>
                <Text style={styles.qtyText}>{item.quantity.toLocaleString('es-AR', { maximumFractionDigits: 20 })}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Aumentar cantidad de la partida ${index + 1}`}
                  style={styles.iconButton}
                  onPress={() => handleUpdateQty(item.id, 1)}
                >
                  <Ionicons name="add" size={18} color={COLORS.secondary} />
                </TouchableOpacity>
              </View>}
            </View>
            <View style={styles.priceField}>
              <Text style={styles.fieldLabel}>{unit ? `Precio por ${unit}` : 'Precio unitario'}</Text>
              <View style={styles.priceInputWrapper}>
                <Text style={styles.fieldLabel}>$</Text>
                <TextInput
                  style={styles.priceInput}
                  accessibilityLabel={`Precio unitario de la partida ${index + 1}`}
                  keyboardType="numeric"
                  selectTextOnFocus
                  placeholder={collectorDraft ? 'Pendiente' : '0'}
                  value={displayPrice}
                  onChangeText={(text) => {
                    if (!itemId) return;
                    setPriceDrafts((prev) => ({ ...prev, [itemId]: text }));
                    updateItemPrice(itemId, parseNumber(text));
                  }}
                  onBlur={() => {
                    if (!itemId) return;
                    setPriceDrafts((prev) => ({
                      ...prev,
                      [itemId]: item.price ? item.price.toString() : '',
                    }));
                  }}
                />
              </View>
            </View>
          </View>
          <View style={[styles.itemRow, styles.itemTotal]}>
            <Text style={styles.fieldLabel}>Total de la partida</Text>
            <Text style={styles.itemTotalValue}>{collectorDraft && item.price <= 0 ? 'Pendiente' : operationMoney(item.price * item.quantity)}</Text>
          </View>
        </View>
      );
    });
  };

  const renderSummary = () => (
    <View style={[styles.panel, styles.summaryBox]}>
      <Text accessibilityRole="header" style={styles.panelTitle}>Resumen del importe</Text>
      <View style={styles.itemRow}>
        <Text style={styles.fieldLabel}>Mano de obra</Text>
        <Text style={styles.itemTotalValue}>{operationMoney(laborTotal)}</Text>
      </View>
      <View style={styles.itemRow}>
        <Text style={styles.fieldLabel}>Materiales</Text>
        <Text style={styles.itemTotalValue}>{collectorPricesPending ? 'Pendiente' : operationMoney(materialTotal)}</Text>
      </View>
      <View style={[styles.itemRow, styles.subtotalRow]}>
        <Text style={styles.secondaryLabel}>Subtotal</Text>
        <Text style={styles.itemTotalValue}>{collectorPricesPending ? 'Pendiente' : operationMoney(subtotal)}</Text>
      </View>
      <View style={styles.itemRow}>
        <View style={styles.adjustmentCopy}>
          <Text style={styles.secondaryLabel}>Descuento</Text>
          {discountAmount > 0 ? <Text style={styles.fieldLabel}>− {operationMoney(discountAmount)}</Text> : null}
        </View>
        <View style={styles.discountInputContainer}>
          <TextInput
            accessibilityLabel="Descuento en porcentaje"
            style={styles.discountInput}
            keyboardType="numeric"
            selectTextOnFocus
            value={discount.toString()}
            onChangeText={(text) => setDiscount(Math.min(100, Math.max(0, parseNumber(text))))}
          />
          <Text style={styles.fieldLabel}>%</Text>
        </View>
      </View>
      {isOfferFlow && (
        <View style={styles.itemRow}>
          <Text style={styles.fieldLabel}>Tiempo estimado</Text>
          <View style={styles.discountInputContainer}>
            <TextInput
              accessibilityLabel="Tiempo estimado en horas"
              style={styles.discountInput}
              keyboardType="numeric"
              placeholder="24"
              selectTextOnFocus
              value={offerEtaHours}
              onChangeText={setOfferEtaHours}
            />
            <Text style={styles.fieldLabel}>hs</Text>
          </View>
        </View>
      )}
      <View style={styles.itemRow}>
        <View style={styles.adjustmentCopy}>
          <Text style={styles.secondaryLabel}>IVA {taxRate.toLocaleString('es-AR', { style: 'percent', maximumFractionDigits: 2 })}</Text>
          {applyTax ? <Text style={styles.fieldLabel}>+ {operationMoney(taxAmount)}</Text> : null}
        </View>
        <Switch
          accessibilityLabel="Aplicar IVA"
          value={applyTax}
          onValueChange={(value) => {
            handleSmartInteraction('light');
            setApplyTax(value);
          }}
          trackColor={{ false: COLORS.border, true: COLORS.primary }}
          thumbColor={COLORS.white}
        />
      </View>
    </View>
  );

  // --- UI PRINCIPAL ---
  const screenTitle = isOfferFlow ? 'Presupuesto para oferta' : isEditMode ? 'Editar presupuesto'
    : duplicateQuoteId ? 'Duplicar presupuesto' : 'Nuevo presupuesto';
  const retryLoad = () => {
    hasLoadedData.current = null;
    setFormReady(false);
    setStorageError('');
    setAttempt(value => value + 1);
  };
  if (!formReady || storageError) {
    return <View style={styles.mainContainer}>
      <ScreenHeader showBack />
      <BrandScrollView contentContainerStyle={styles.scrollContent}>
        <ScreenTitle title={screenTitle} />
        <View style={styles.panel}>
          {conflict ? <>
            <Text accessibilityRole="header" style={styles.panelTitle}>Hay cambios en el presupuesto</Text>
            <Text style={styles.draftNote}>El presupuesto cambió desde que guardaste esta copia. Podés recuperar tus datos y revisarlos antes de guardar.</Text>
            <TouchableOpacity accessibilityRole="button" style={styles.draftButton} onPress={() => restoreDraft(conflict)}>
              <Text style={styles.draftButtonLabel}>Recuperar mi borrador</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={styles.draftButton} onPress={discardDraft}>
              <Text style={styles.draftButtonLabel}>Descartar copia local</Text>
            </TouchableOpacity>
          </> : initialError || storageError ? <>
            <Text accessibilityRole="alert" style={styles.draftNote}>{storageError || initialError}</Text>
            <TouchableOpacity accessibilityRole="button" style={styles.draftButton} onPress={retryLoad}>
              <Text style={styles.draftButtonLabel}>Reintentar</Text>
            </TouchableOpacity>
            {storageError && initialForm.current ? <TouchableOpacity accessibilityRole="button" style={styles.draftButton} onPress={discardDraft}>
              <Text style={styles.draftButtonLabel}>Descartar copia local</Text>
            </TouchableOpacity> : null}
          </> : <ActivityIndicator accessibilityLabel="Cargando el borrador" color={COLORS.brand} />}
        </View>
      </BrandScrollView>
    </View>;
  }
  const autoSaveMessage = draft.status === 'saved' ? 'Guardado en este dispositivo'
    : draft.status === 'saving' ? 'Guardando borrador…'
    : draft.status === 'error' ? 'No pudimos guardar el borrador en este dispositivo.' : '';
  const surfaceCalculator = <SurfaceCalculator key={initKey} visible={activeCategory === 'labor'} initialUnit={calculatorUnit}
    projectCatalog={projectQuote} onAdd={(reference, quantity, price, measurements) => handleAddItem({
      source: 'manual', name: reference.name, quantity, price, reference,
    }, measurements)} />;

  return (
    <View style={styles.mainContainer}>
        <ScreenHeader
          showBack
        />
        
        <View style={[styles.centerWebContainer, IS_WEB && contentMaxWidth ? { maxWidth: contentMaxWidth } : null]}>
            <KeyboardAvoidingView 
                behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
                style={{ flex: 1 }}
                // Ajuste fino para que el teclado no tape el input de Google
                keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
            >
                <BrandScrollView
                    contentContainerStyle={[styles.scrollContent, IS_WEB && styles.scrollContentWeb]} 
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="always"
                    pointerEvents={isSaving ? 'none' : 'auto'}
                >
                    <ScreenTitle title={screenTitle} subtitle={projectQuote?.trade.label} />
                    {calculatorUnit ? surfaceCalculator : null}
                    {autoSaveMessage ? (
                      <View style={styles.draftBar}>
                        <Ionicons name={draft.status === 'saved' ? 'checkmark-circle-outline' : 'save-outline'} size={19} color={COLORS.brand} />
                        <View style={styles.draftStatus}>
                          {recovered && draft.status === 'saved' ? <Text style={styles.draftButtonLabel}>Borrador recuperado</Text> : null}
                          <Text accessibilityLiveRegion="polite" style={styles.draftNote}>{autoSaveMessage}</Text>
                        </View>
                        {draft.status === 'error' ? <TouchableOpacity accessibilityRole="button" style={styles.draftButton}
                          onPress={() => { void draft.flush(); }}>
                          <Text style={styles.draftButtonLabel}>Reintentar</Text>
                        </TouchableOpacity> : draft.hasDraft ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Descartar borrador local"
                          style={styles.draftButton} onPress={discardDraft}>
                          <Text style={styles.draftButtonLabel}>Descartar</Text>
                        </TouchableOpacity> : null}
                      </View>
                    ) : null}
                    {!isEditMode && !isOfferFlow ? (
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Usar plantilla"
                        style={styles.templateButton} onPress={() => setTemplateOpen(true)}>
                        <Ionicons name="layers-outline" size={20} color={COLORS.brand} />
                        <Text style={styles.templateLabel}>Usar plantilla</Text>
                        <Ionicons name="chevron-forward" size={16} color={COLORS.brand} />
                      </TouchableOpacity>
                    ) : null}
                    <View style={styles.addressWrapper}>
                        <View style={styles.panel}>
                            <Text accessibilityRole="header" style={[styles.panelTitle, styles.clientHeading]}>Cliente y obra</Text>
                            <ClientAddressForm 
                                key={formReset}
                                variant="inline"
                                initialName={clientName}
                                initialAddress={clientAddress}
                                initialLocation={location}
                                onClientNameChange={setClientName}
                                onAddressInput={text => {
                                    if (text === clientAddress) return;
                                    setClientAddress(text);
                                    setLocation({ lat: 0, lng: 0 });
                                }}
                                onLocationChange={(addr, lat, lng) => {
                                    setClientAddress(addr);
                                    setLocation({ lat, lng });
                                }}
                            />
                            {!isOfferFlow ? <View style={styles.workTitleField}>
                                <Text style={styles.secondaryLabel}>Título del trabajo <Text style={styles.fieldLabel}>· Opcional</Text></Text>
                                <TextInput accessibilityLabel="Título del trabajo"
                                    placeholder="Ej. Refacción de cocina" placeholderTextColor={COLORS.textLight}
                                    value={workTitle} maxLength={220}
                                    onChangeText={value => setTitleField({ scope: initKey, value, edited: true })}
                                    style={styles.workTitleInput} />
                            </View> : null}
                        </View>
                    </View>

                    <View style={styles.sections}>
                        <View style={[styles.contentGrid, isWideLayout && styles.contentGridWide]}>
                            <View style={styles.mainColumn}>
                                <View style={styles.panel}>
                                    <View style={styles.panelHeader}>
                                        <Text accessibilityRole="header" style={styles.panelTitle}>Partidas</Text>
                                        {activeItems.length > 0 ? <Text style={styles.fieldLabel}>
                                            {activeItems.length} {activeItems.length === 1 ? 'partida' : 'partidas'}
                                        </Text> : null}
                                    </View>
                                    <View style={styles.costsCard}>
                                        <View style={styles.tabsWrapper}>
                                            <View style={styles.tabsContainer} accessibilityRole="tablist">
                                                <TouchableOpacity
                                                    accessibilityRole="tab"
                                                    accessibilityLabel="Mano de obra"
                                                    accessibilityState={{ selected: activeCategory === 'labor' }}
                                                    onPress={() => {
                                                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                                        setActiveCategory('labor');
                                                    }}
                                                    style={[styles.tab, activeCategory === 'labor' && styles.activeTab]}
                                                >
                                                    <Text style={[styles.tabText, activeCategory === 'labor' && styles.activeTabText]}>
                                                        Mano de obra
                                                    </Text>
                                                    <View style={[styles.tabBadge, activeCategory === 'labor' && styles.tabBadgeActive]}>
                                                        <Text style={[styles.tabBadgeText, activeCategory === 'labor' && styles.tabBadgeTextActive]}>
                                                            {laborCount}
                                                        </Text>
                                                    </View>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    accessibilityRole="tab"
                                                    accessibilityLabel="Materiales"
                                                    accessibilityState={{ selected: activeCategory === 'material' }}
                                                    onPress={() => {
                                                        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                                                        setActiveCategory('material');
                                                    }}
                                                    style={[styles.tab, activeCategory === 'material' && styles.activeTab]}
                                                >
                                                    <Text style={[styles.tabText, activeCategory === 'material' && styles.activeTabText]}>
                                                        Materiales
                                                    </Text>
                                                    <View style={[styles.tabBadge, activeCategory === 'material' && styles.tabBadgeActive]}>
                                                        <Text style={[styles.tabBadgeText, activeCategory === 'material' && styles.tabBadgeTextActive]}>
                                                            {materialCount}
                                                        </Text>
                                                    </View>
                                                </TouchableOpacity>
                                            </View>
                                        </View>

                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel="Agregar partida"
                                            style={styles.addBlockBtn}
                                            onPress={() => {
                                                handleSmartInteraction('light');
                                                setSelectorOpen(true);
                                            }}
                                        >
                                            <Ionicons name="add-circle-outline" size={20} color={COLORS.text} />
                                            <Text style={styles.addBlockText}>Agregar partida</Text>
                                        </TouchableOpacity>
                                        <View style={styles.listContainer}>
                                            {renderItemList(activeCategory)}
                                        </View>

                                        {!calculatorUnit ? surfaceCalculator : null}

                                    </View>
                                </View>
                                {!isWideLayout && renderSummary()}
                                {!isOfferFlow && (!isEditMode || savedCommercial) ? (
                                    <QuoteCommercialFields values={commercial} error={showRequired ? commercialError : ''}
                                        onChange={(field, value) => setCommercialFields(current => ({
                                            key: initKey,
                                            initial: current?.key === initKey ? current.initial : emptyCommercialTerms,
                                            values: { ...(current?.key === initKey ? current.values : emptyCommercialTerms), [field]: value },
                                        }))} />
                                ) : null}
                                <View style={styles.panel}>
                                    <View style={styles.panelHeader}>
                                        <View style={styles.panelHeaderLeft}>
                                            <Text accessibilityRole="header" style={styles.panelTitle}>Adjuntos</Text>
                                        </View>
                                        <View style={styles.panelHeaderRight}>
                                            {showAttachments && (
                                                <TouchableOpacity
                                                    style={[styles.attachmentsAction, attachmentsUploading && styles.attachmentsActionDisabled]}
                                                    onPress={handlePickAttachments}
                                                    disabled={attachmentsUploading}
                                                >
                                                    {attachmentsUploading ? (
                                                        <ActivityIndicator size="small" color={COLORS.primary} />
                                                    ) : (
                                                        <Ionicons name="cloud-upload-outline" size={18} color={COLORS.primary} />
                                                    )}
                                                    <Text style={styles.attachmentsActionText}>Agregar</Text>
                                                </TouchableOpacity>
                                            )}
                                            <TouchableOpacity
                                                style={styles.collapsePill}
                                                onPress={() => setShowAttachments((prev) => !prev)}
                                            >
                                                <Text style={styles.collapseText}>
                                                    {showAttachments ? 'Ocultar' : 'Mostrar'}
                                                </Text>
                                                <Ionicons
                                                    name={showAttachments ? 'chevron-up' : 'chevron-down'}
                                                    size={16}
                                                    color="#64748B"
                                                />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                    {showAttachments && (
                                        <>
                                            <View style={styles.attachmentsGrid}>
                                                {attachments.length === 0 ? (
                                                    <TouchableOpacity style={styles.attachmentsEmpty} onPress={handlePickAttachments}>
                                                        <Ionicons name="image-outline" size={28} color="#94A3B8" />
                                                        <Text style={styles.attachmentsEmptyText}>Toca para subir imagenes</Text>
                                                    </TouchableOpacity>
                                                ) : (
                                                    attachments.map((item) => {
                                                        const previewUri = item.url || item.localUri;
                                                        return (
                                                            <View key={item.id} style={styles.attachmentTile}>
                                                                {previewUri ? (
                                                                    <Image source={{ uri: previewUri }} style={styles.attachmentImage} />
                                                                ) : (
                                                                    <View style={styles.attachmentPlaceholder}>
                                                                        <Ionicons name="image-outline" size={24} color="#CBD5E1" />
                                                                    </View>
                                                                )}
                                                                {item.isUploading && (
                                                                    <View style={styles.attachmentOverlay}>
                                                                        <ActivityIndicator color="#FFF" />
                                                                    </View>
                                                                )}
                                                            </View>
                                                        );
                                                    })
                                                )}
                                            </View>
                                            <Text style={styles.attachmentsNote}>
                                                {attachments.some(item => item.localUri && !item.url && !item.isUploading)
                                                  ? 'Guardá el presupuesto para conservar las fotos pendientes.'
                                                  : canUploadAttachments ? 'Se suben al instante.' : 'Se suben al guardar el presupuesto.'}
                                            </Text>
                                        </>
                                    )}
                                </View>
                            </View>
                            {isWideLayout && (
                                <View style={styles.sideColumn}>
                                    {renderSummary()}
                                </View>
                            )}
                        </View>
                        
                    </View>
                </BrandScrollView>

                <OfixBottomControls safeArea="include" style={styles.footer}>
                    {saveError ? <Text accessibilityRole="alert" style={styles.requiredNote}>{saveError}</Text> : null}
                    {showRequired && (missingDetail || commercialError) ? (
                      <Text accessibilityRole="alert" style={styles.requiredNote}>{missingDetail || commercialError}</Text>
                    ) : null}
                    <View style={styles.footerContent} testID="quote-editor-footer">
                        <View style={styles.footerInfo}>
                            <Text style={styles.fieldLabel}>Total del presupuesto</Text>
                            <Text accessibilityLiveRegion="polite" style={styles.footerTotalValue}>{collectorPricesPending ? 'Pendiente' : operationMoney(totalWithTax)}</Text>
                        </View>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={saveLabel}
                            accessibilityState={{ disabled: isSaving, busy: isSaving }}
                            style={styles.mainBtn}
                            onPress={handleSave}
                            disabled={isSaving}
                        >
                            {isSaving ? <ActivityIndicator color={COLORS.text} /> : (
                                <Text style={styles.mainBtnText}>{saveLabel}</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </OfixBottomControls>
            </KeyboardAvoidingView>
        </View>

        {isSelectorOpen ? <ItemSelector
            visible
            onClose={closeItemSelector}
            onSelect={handleAddItem}
            filterType={activeCategory}
            projectCatalog={activeCategory === 'labor' ? projectQuote : undefined}
            initialItemId={focusedCatalogItem}
        /> : null}
        {templateOpen ? <ServiceSelector owner={owner} onClose={() => setTemplateOpen(false)} onSelect={chooseTemplate} /> : null}
        {measurementItem?.surfaceMeasurements ? (
          <QuoteItemMeasurementEditor key={measurementItem.id} itemName={measurementItem.name} unitPrice={measurementItem.price}
            measurements={measurementItem.surfaceMeasurements} onClose={() => setMeasurementEdit(undefined)}
            onApply={measurements => {
              updateSurfaceMeasurements(measurementItem.id, measurements);
              setMeasurementEdit(undefined);
            }} />
        ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: { flex: 1, backgroundColor: COLORS.background },
  centerWebContainer: { 
    flex: 1, 
    width: '100%', 
    alignSelf: 'center',
  },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  scrollContentWeb: { paddingHorizontal: 16 },
  addressWrapper: {
    paddingTop: 4,
    paddingBottom: 4,
    zIndex: 9999,
    elevation: 30,
    position: 'relative',
    overflow: 'visible',
    gap: 16,
  },
  panel: {
    backgroundColor: COLORS.card,
    borderRadius: LAYOUT.cardRadius,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  draftBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12,
    paddingVertical: 4, marginBottom: 12, backgroundColor: COLORS.card, borderWidth: 1,
    borderColor: COLORS.border, borderRadius: 12, minHeight: LAYOUT.touchTarget },
  draftStatus: { flex: 1, minWidth: 0, gap: 2 },
  draftNote: { fontFamily: FONTS.body, color: COLORS.textSecondary, fontSize: 12, lineHeight: 17 },
  draftButton: { minHeight: LAYOUT.touchTarget, justifyContent: 'center', paddingHorizontal: 6 },
  draftButtonLabel: { fontFamily: FONTS.subtitle, color: COLORS.brand, fontSize: 12 },
  templateButton: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', gap: 9,
    borderRadius: 12, paddingHorizontal: 12, marginBottom: 12, backgroundColor: COLORS.accentSoft },
  templateLabel: { flex: 1, minWidth: 0, fontFamily: FONTS.title, color: COLORS.brand, fontSize: 13 },
  clientHeading: { marginBottom: 14 },
  workTitleField: { gap: 7, marginTop: 14 },
  workTitleInput: { ...FORM.input, backgroundColor: COLORS.background },
  sections: { zIndex: 1, marginTop: 12 },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  panelHeaderLeft: { flexGrow: 1 },
  panelHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  panelTitle: { fontSize: 17, color: COLORS.text, fontFamily: FONTS.title },
  collapsePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: LAYOUT.touchTarget,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
  },
  collapseText: { fontSize: 12, color: COLORS.text, fontFamily: FONTS.subtitle },

  contentGrid: { gap: 18 },
  contentGridWide: { flexDirection: 'row', alignItems: 'flex-start' },
  mainColumn: { flex: 1, minWidth: 0, gap: 16 },
  sideColumn: { width: 340, flexShrink: 0, gap: 16 },
  
  costsCard: { gap: 10 },

  attachmentsAction: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  attachmentsActionDisabled: { opacity: 0.6 },
  attachmentsActionText: { fontSize: 12, color: COLORS.primary, fontWeight: '700' },
  attachmentsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  attachmentTile: { width: 86, height: 86, borderRadius: 12, overflow: 'hidden', backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  attachmentImage: { width: '100%', height: '100%' },
  attachmentPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  attachmentOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(15, 23, 42, 0.6)', alignItems: 'center', justifyContent: 'center' },
  attachmentsEmpty: { width: '100%', minHeight: 96, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', borderStyle: 'dashed', backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center', gap: 6 },
  attachmentsEmptyText: { fontSize: 12, color: '#94A3B8', fontWeight: '600' },
  attachmentsNote: { marginTop: 8, fontSize: 11, color: '#94A3B8', fontWeight: '600' },
  
  tabsWrapper: { minWidth: 0 },
  tabsContainer: { flexDirection: 'row', backgroundColor: COLORS.surfaceMuted, borderRadius: 12, padding: 3, gap: 3 },
  tab: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 5, minHeight: LAYOUT.touchTarget, padding: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  activeTab: { backgroundColor: COLORS.secondary },
  tabText: { fontSize: 13, color: COLORS.textLight, textAlign: 'center', fontFamily: FONTS.subtitle, flexShrink: 1 },
  activeTabText: { color: COLORS.white },
  tabBadge: { minWidth: 22, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 999, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  tabBadgeActive: { backgroundColor: COLORS.accentSoft },
  tabBadgeText: { fontSize: 11, fontFamily: FONTS.title, color: COLORS.textLight },
  tabBadgeTextActive: { color: COLORS.text },

  listContainer: { gap: 10 },
  itemCard: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 8,
  },
  itemRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  fieldLabel: { fontSize: 12, color: COLORS.textLight, fontFamily: FONTS.subtitle },
  itemNameInput: { ...FORM.input, fontFamily: FONTS.subtitle, fontSize: 15, textAlignVertical: 'top', backgroundColor: COLORS.background },
  itemFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quantityField: { flexGrow: 1, flexBasis: 126, gap: 5 },
  priceField: { flexGrow: 1, flexBasis: 104, gap: 5 },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  iconButton: { width: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  qtyText: { flex: 1, textAlign: 'center', fontSize: 14, fontFamily: FONTS.title, color: COLORS.text },
  measuredQuantity: { minHeight: LAYOUT.touchTarget + 2 },
  priceInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: LAYOUT.touchTarget + 2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 8,
    gap: 4,
    backgroundColor: COLORS.background,
  },
  priceInput: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, color: COLORS.text, fontSize: 16, fontFamily: FONTS.title, textAlign: 'right' },
  itemTotal: { padding: 9, borderRadius: 9, backgroundColor: COLORS.accentSoft },
  itemTotalValue: { color: COLORS.text, fontFamily: FONTS.title, fontSize: 14, flexShrink: 1 },
  emptyContainer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: COLORS.surfaceMuted },
  emptyText: { flex: 1, color: COLORS.textLight, fontSize: 13, fontFamily: FONTS.subtitle },
  addBlockBtn: { ...FORM.button, flexDirection: 'row', gap: 8, backgroundColor: COLORS.accentSoft },
  addBlockText: { ...FORM.buttonText, fontFamily: FONTS.title },

  summaryBox: { gap: 10 },
  subtotalRow: { paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  secondaryLabel: { color: COLORS.text, fontFamily: FONTS.subtitle, fontSize: 13 },
  adjustmentCopy: { flex: 1, minWidth: 0, gap: 3 },
  discountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 96,
    flexShrink: 0,
    minHeight: LAYOUT.touchTarget,
    gap: 6,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  discountInput: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget - 2, textAlign: 'right', fontFamily: FONTS.title, fontSize: 16, color: COLORS.text },

  footer: { backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border },
  requiredNote: { color: '#8E2833', fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18, paddingHorizontal: 14, paddingTop: 8 },
  footerContent: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  footerInfo: { flexGrow: 1, minWidth: 0, gap: 2 },
  footerTotalValue: { fontSize: 19, lineHeight: 24, color: COLORS.brand, fontFamily: FONTS.title, fontVariant: ['tabular-nums'] },
  mainBtn: { ...FORM.button, minWidth: 132 },
  mainBtnText: { ...FORM.buttonText, fontFamily: FONTS.title, textAlign: 'center' },
});
