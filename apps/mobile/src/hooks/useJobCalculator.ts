import { useState, useMemo } from 'react';
import { appendJobItem, type JobItemInput } from '../utils/jobItems';
import { summarizeSurfaceMeasurements, type SurfaceMeasurement } from '../utils/surfaceMeasurements';

export interface JobItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  isActive: boolean;
  type: 'labor' | 'material' | 'consumable';
  // Agregamos 'category' opcional para compatibilidad con la UI nueva
  category?: 'labor' | 'material' | 'consumable';
  unit?: string | null;
  technicalNotes?: string | null;
  sourceRef?: string | null;
  masterItemId?: string | null;
  surfaceMeasurements?: SurfaceMeasurement[];
  metadata?: Record<string, unknown>;
}

export const useJobCalculator = (initialItems: JobItem[] = []) => {
  const [items, setItems] = useState<JobItem[]>(initialItems);
  
  // DATOS DEL CLIENTE
  const [clientName, setClientName] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  
  // FECHA
  const [scheduledDate, setScheduledDate] = useState<Date | null>(null);
  
  // FINANCIEROS
  // Descuento en porcentaje (0-100)
  const [discount, setDiscount] = useState(0);
  const [applyTax, setApplyTax] = useState(false);

  // 1. Actualizar Cantidad
  const updateQuantity = (id: string, delta: number) => {
    setItems(prev => prev.map(item => {
      if (item.id === id && !item.surfaceMeasurements) {
        const quantity = item.quantity + delta;
        return quantity > 0 ? { ...item, quantity } : item;
      }
      return item;
    }));
  };

  const updateSurfaceMeasurements = (id: string, measurements: SurfaceMeasurement[]) => {
    const { net } = summarizeSurfaceMeasurements(measurements);
    if (net === null) return;
    setItems(prev => prev.map(item => item.id === id && item.surfaceMeasurements
      ? { ...item, quantity: net, surfaceMeasurements: measurements } : item));
  };

  // 2. Actualizar Precio (RENOMBRADO para claridad en la UI)
  const updateItemPrice = (id: string, newPrice: number) => {
    setItems(prev => prev.map(item => {
      if (item.id === id) return {
        ...item,
        price: newPrice,
        ...(item.metadata?.cagp_reference && item.price !== newPrice
          ? { metadata: { ...item.metadata, price_kind: 'own' } } : {}),
      };
      return item;
    }));
  };

  // 2.1 Actualizar Nombre
  const updateItemName = (id: string, newName: string) => {
    setItems(prev => prev.map(item => {
      if (item.id === id) return { ...item, name: newName };
      return item;
    }));
  };

  // 3. Activar/Desactivar
  const toggleItem = (id: string) => {
    setItems(prev => prev.map(item => {
      if (item.id === id) return { ...item, isActive: !item.isActive };
      return item;
    }));
  };

  const addItem = (item: JobItemInput) => {
    setItems(current => appendJobItem(current, item));
  };

  const addItems = (entries: readonly JobItemInput[]) => {
    setItems(current => entries.reduce((next, entry) => appendJobItem(next, entry, { catalogBatch: true }), current));
  };

  // 5. Eliminar
  const removeItem = (id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
  };

  // CÁLCULOS
  const totals = useMemo(() => {
    const subtotal = items.reduce((acc, item) => {
      return item.isActive ? acc + (item.price * item.quantity) : acc;
    }, 0);

    const discountPercent = Math.min(100, Math.max(0, discount));
    const discountAmount = subtotal * (discountPercent / 100);
    const totalAfterDiscount = Math.max(0, subtotal - discountAmount);
    const taxAmount = applyTax ? totalAfterDiscount * 0.21 : 0;
    const total = totalAfterDiscount + taxAmount;
    
    return { subtotal, discountPercent, discountAmount, taxAmount, total };
  }, [items, discount, applyTax]);

  return {
    items, setItems,
    clientName, setClientName,
    clientAddress, setClientAddress,
    scheduledDate, setScheduledDate,
    // Acciones
    updateQuantity, updateSurfaceMeasurements, updateItemPrice, updateItemName, toggleItem, addItem, addItems, removeItem,
    // Dinero
    discount, setDiscount, applyTax, setApplyTax, totals
  };
};
