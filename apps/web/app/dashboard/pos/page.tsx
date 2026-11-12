'use client';

import { useState, useEffect, useRef, JSX } from 'react';
import { Search, ShoppingCart, Plus, Minus, Trash2, CreditCard, Loader2, CheckCircle2, Banknote, Smartphone, Printer, X } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

interface Medicine {
  id: number;
  medicineName?: string;
  name?: string;
  price?: number;
}

interface Batch {
  id: number;
  medicineId: number;
  batchNumber: string;
  currentQuantity: number;
  sellingPrice: number;
  medicineName?: string;
  sku?: string;
}

interface CartItem {
  batchId: number;
  medicineId: number;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  imageUrl: string;
}

interface ReceiptData {
  receiptNumber: string;
  items: CartItem[];
  total: number;
  subtotal: number;
  taxableBase: number;
  tax: number;
  method: string;
  amountTendered?: number;
  change?: number;
  date: string;
  time: string;
  cashierName: string;
  customerName: string;
  isRefund: boolean;
  businessName: string;
  branchName: string;
}

export default function POSPage(): JSX.Element {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'M-Pesa' | 'Card'>('Cash');
  const [amountTendered, setAmountTendered] = useState<string>('');
  const [isRefundMode, setIsRefundMode] = useState<boolean>(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [paperSize, setPaperSize] = useState<'80mm' | '58mm'>('80mm');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Dynamic Tenant Info
  const [cashierName, setCashierName] = useState<string>('System Admin');
  const [businessName, setBusinessName] = useState<string>('SmartCare POS');
  const [branchName, setBranchName] = useState<string>('Main Branch');
  
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Dynamically load the multi-tenant context for the receipt
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        if (userObj.name) setCashierName(userObj.name);
        if (userObj.tenantName) setBusinessName(userObj.tenantName);
        if (userObj.branchName) setBranchName(userObj.branchName);
      } catch (e) {}
    }

    const fetchData = async () => {
      try {
        const [medsJson, bthsJson] = await Promise.all([
          apiClient('/api/medicines', { headers: { 'x-branch-id': '1', 'x-terminal-id': '1' } }),
          apiClient('/api/inventory/batches', { headers: { 'x-branch-id': '1', 'x-terminal-id': '1' } })
        ]);

        setMedicines(Array.isArray(medsJson) ? medsJson : medsJson.data || []);
        setBatches(Array.isArray(bthsJson) ? bthsJson : bthsJson.data || []);
      } catch (error) {
        console.error('Error fetching POS data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const getMedicineName = (batch: Batch, safeMedicines: Medicine[]) => {
    const med = safeMedicines.find(m => m.id === batch.medicineId);
    return batch.medicineName || med?.medicineName || med?.name || `Unnamed Product`;
  };

  const getPlaceholderImage = (name: string): string => `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=f1f5f9&color=64748b&size=200`;

  const addToCart = (batch: Batch) => {
    if (!batch.medicineId) {
      alert('CRITICAL ERROR: This batch has a corrupted or missing Medicine ID. It cannot be sold.');
      return;
    }
    
    if (typeof batch.sellingPrice !== 'number' || batch.sellingPrice < 0) {
      alert('ERROR: This product does not have a valid selling price configured.');
      return;
    }

    if (batch.currentQuantity <= 0 && !isRefundMode) {
      alert('This product is out of stock!');
      return;
    }

    const medName = getMedicineName(batch, medicines);
    const unitPrice = batch.sellingPrice;
    const existing = cart.find(item => item.batchId === batch.id);

    if (existing) {
      if (existing.quantity >= batch.currentQuantity && !isRefundMode) {
        alert(`Only ${batch.currentQuantity} items available in stock!`);
        return;
      }
      setCart(cart.map(item => 
        item.batchId === batch.id 
          ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * unitPrice }
          : item
      ));
    } else {
      setCart([...cart, {
        batchId: batch.id,
        medicineId: batch.medicineId,
        medicineName: medName,
        batchNumber: batch.batchNumber,
        quantity: 1,
        unitPrice: unitPrice,
        subtotal: unitPrice,
        imageUrl: `/${medName.replace(/\s+/g, '')}.jpg`
      }]);
    }
  };

  const handleBarcodeScan = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchQuery) {
      const match = batches.find(b => 
        b.batchNumber?.toLowerCase() === searchQuery.toLowerCase() || 
        b.sku?.toLowerCase() === searchQuery.toLowerCase()
      );
      if (match) {
        addToCart(match);
        setSearchQuery('');
      }
    }
  };

  const removeFromCart = (batchId: number) => setCart(cart.filter(item => item.batchId !== batchId));

  const updateQuantity = (batchId: number, delta: number) => {
    setCart(cart.map(item => {
      if (item.batchId === batchId) {
        const batch = batches.find(b => b.id === batchId);
        const maxQty = batch?.currentQuantity ?? 0;
        const newQty = item.quantity + delta;
        
        if (newQty <= 0) return null;
        if (newQty > maxQty && !isRefundMode) {
          alert(`Only ${maxQty} items available in stock!`);
          return item;
        }
        return { ...item, quantity: newQty, subtotal: newQty * item.unitPrice };
      }
      return item;
    }).filter(Boolean) as CartItem[]);
  };

  const rawSubtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
  const cartSubtotal = isRefundMode ? -Math.abs(rawSubtotal) : rawSubtotal;
  
  // Cleaned up restaurant logic - using standard VAT if applicable
  const taxRate = 0.16; 
  const taxableBaseNet = cartSubtotal / (1 + taxRate);
  const cartTax = taxableBaseNet * taxRate;
  const cartTotal = cartSubtotal; 
  
  const tendered = parseFloat(amountTendered) || 0;
  const isCashShort = paymentMethod === 'Cash' && !isRefundMode && (tendered < (cartTotal - 0.01));
  const changeDue = paymentMethod === 'Cash' && tendered > cartTotal && !isRefundMode ? tendered - cartTotal : 0;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (isCashShort) {
      alert('Amount tendered cannot be less than the total amount.');
      return;
    }
    
    setProcessing(true);

    const receiptNum = `TRX-${Math.floor(Math.random() * 900000) + 100000}`;
    const payload = {
      receiptNumber: receiptNum,
      paymentMethod: paymentMethod.toLowerCase(),
      isRefund: isRefundMode,
      items: cart.map(item => ({
        medicineId: item.medicineId,
        batchId: item.batchId,
        quantity: isRefundMode ? -Math.abs(item.quantity) : item.quantity,
      }))
    };

    try {
      await apiClient('/api/pos/sales', {
        method: 'POST',
        headers: { 'x-branch-id': '1', 'x-terminal-id': '1' },
        body: JSON.stringify(payload),
      });

      const now = new Date();
      setReceipt({
        receiptNumber: receiptNum,
        items: [...cart],
        total: Math.abs(cartTotal),
        subtotal: Math.abs(cartSubtotal),
        taxableBase: Math.abs(taxableBaseNet),
        tax: Math.abs(cartTax),
        method: paymentMethod,
        amountTendered: tendered,
        change: changeDue,
        date: now.toLocaleDateString('en-GB'),
        time: now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }),
        cashierName,
        customerName: 'Walk-in Patient',
        isRefund: isRefundMode,
        businessName,
        branchName
      });
      
      setCart([]);
      setAmountTendered('');
      setIsRefundMode(false);

    } catch (error: any) {
      alert(error.message || 'Checkout failed. Server refused transaction.');
    } finally {
      setProcessing(false);
    }
  };

  const availableBatches = batches.filter(b => {
    if (b.currentQuantity <= 0 && !isRefundMode) return false;
    if (!searchQuery) return true;
    
    const medName = getMedicineName(b, medicines);
    return medName.toLowerCase().includes(searchQuery.toLowerCase()) || 
           b.batchNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
           (b.sku && b.sku.toLowerCase().includes(searchQuery.toLowerCase()));
  });

  return (
    <>
      <style dangerouslySetInnerHTML={{
        __html: `
          @media print {
            @page { margin: 0; }
            html, body { background: white; height: auto !important; overflow: visible !important; }
            header, aside { display: none !important; }
            #pos-layout { display: none !important; }
            #print-receipt-container { 
              display: block !important; 
              margin: 0 auto !important; 
              width: ${paperSize === '80mm' ? '80mm' : '58mm'} !important; 
              max-width: ${paperSize === '80mm' ? '80mm' : '58mm'} !important;
              box-shadow: none !important; 
              font-family: monospace;
            }
          }
          .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
          .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
          .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
          .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        `
      }} />

      <div id="pos-layout" className="flex flex-col lg:flex-row w-full bg-slate-50 relative print:hidden lg:h-[calc(100vh-4rem)]">
        
        {/* Left Side: Product Grid */}
        <div className="flex flex-col w-full lg:flex-1 h-[55vh] lg:h-full overflow-hidden bg-white border-b-8 border-slate-100 lg:border-b-0 lg:border-r lg:border-slate-200 shrink-0 order-1">
          <div className="p-3 sm:p-4 border-b border-slate-200 bg-white z-10 shrink-0 shadow-sm flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Scan Barcode, SKU, or Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleBarcodeScan}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#366498] focus:border-[#366498] focus:bg-white transition-all text-sm outline-none placeholder:text-slate-400"
              />
            </div>
            <button 
              onClick={() => setIsRefundMode(!isRefundMode)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${isRefundMode ? 'bg-red-100 text-red-700 border border-red-300' : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'}`}
            >
              {isRefundMode ? '🔴 Refund Mode' : 'Return / Refund'}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-4 custom-scrollbar bg-slate-50/50">
            {loading ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="h-10 w-10 animate-spin text-[#366498]" />
              </div>
            ) : availableBatches.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-500">
                <ShoppingCart className="h-16 w-16 mb-4 text-slate-300" />
                <p className="text-lg font-medium">No stock found.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                {availableBatches.map(batch => {
                  const medName = getMedicineName(batch, medicines);
                  const qty = batch.currentQuantity;
                  const itemPrice = batch.sellingPrice;
                  const isOutOfStock = qty <= 0;
                  const imgSrc = `/${medName.replace(/\s+/g, '')}.jpg`;

                  return (
                    <button
                      key={batch.id}
                      onClick={() => addToCart(batch)}
                      disabled={isOutOfStock && !isRefundMode}
                      className={`group flex flex-col text-left rounded-2xl border transition-all bg-white overflow-hidden ${
                        isOutOfStock && !isRefundMode
                          ? 'border-red-100 opacity-60 cursor-not-allowed' 
                          : `border-slate-200 hover:shadow-xl active:scale-[0.98] ${isRefundMode ? 'hover:border-red-500' : 'hover:border-[#366498]'}`
                      }`}
                    >
                      <div className="aspect-[4/3] w-full bg-slate-50 relative overflow-hidden flex items-center justify-center shrink-0">
                        <img 
                          src={imgSrc} 
                          alt={medName} 
                          className="object-cover w-full h-full bg-white transition-transform duration-500 group-hover:scale-105"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            if (!target.src.includes('ui-avatars.com')) {
                              target.src = getPlaceholderImage(medName);
                            }
                          }}
                        />
                        {isOutOfStock && !isRefundMode && (
                          <div className="absolute inset-0 bg-white/70 backdrop-blur-[2px] flex items-center justify-center z-10">
                            <span className="bg-red-600 text-white text-xs font-bold px-3 py-1.5 rounded-full uppercase tracking-widest shadow-sm">Out of Stock</span>
                          </div>
                        )}
                      </div>
                      
                      <div className="p-3 flex flex-col flex-1 w-full min-w-0">
                        <h3 className="font-bold text-sm text-slate-900 line-clamp-2 leading-tight mb-2 w-full">{medName}</h3>
                        <span className={`text-[11px] font-bold shrink-0 ${qty <= 5 ? 'text-red-500' : 'text-slate-500'}`}>
                          Stock: {qty}
                        </span>
                        <div className="w-full flex items-center justify-between mt-auto pt-2.5 border-t border-slate-100">
                          <span className="font-extrabold text-sm text-slate-900">KES {itemPrice.toLocaleString('en-US')}</span>
                          <div className={`h-7 w-7 rounded-full flex items-center justify-center transition-all ${isRefundMode ? 'bg-red-50 text-red-600 group-hover:bg-red-600 group-hover:text-white' : 'bg-[#366498]/10 text-[#366498] group-hover:bg-[#366498] group-hover:text-white'}`}>
                            {isRefundMode ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Cart & Checkout */}
        <div className="flex flex-col w-full lg:w-[380px] xl:w-[420px] h-auto lg:h-full bg-white lg:shadow-2xl z-20 shrink-0 order-2">
          
          <div className={`p-3 sm:p-4 text-white flex justify-between items-center shrink-0 ${isRefundMode ? 'bg-[#4a1c1c]' : 'bg-[#1b2a4a]'}`}>
            <h2 className="font-bold text-base flex items-center gap-2">
              <ShoppingCart className={`h-4 w-4 ${isRefundMode ? 'text-red-400' : 'text-emerald-400'}`} /> 
              {isRefundMode ? 'Refund Order' : 'Current Order'}
            </h2>
            <span className="bg-white/10 px-3 py-1 rounded-lg text-xs font-bold tracking-wider">{cart.length} items</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 custom-scrollbar bg-slate-50/50 space-y-2">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 py-10">
                <ShoppingCart className="h-12 w-12 mb-3 text-slate-300" />
                <p className="font-bold text-sm text-slate-500">Cart is empty</p>
              </div>
            ) : cart.map(item => (
              <div key={item.batchId} className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-2 transition-all hover:border-slate-300">
                <div className="flex justify-between items-start gap-3">
                  <h4 className="font-bold text-sm text-slate-900 leading-snug">{item.medicineName}</h4>
                  <button onClick={() => removeFromCart(item.batchId)} className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-1.5 rounded-xl transition-colors shrink-0">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex justify-between items-center mt-auto border-t border-slate-50 pt-2">
                  <span className={`font-extrabold text-sm ${isRefundMode ? 'text-red-600' : 'text-slate-900'}`}>
                    {isRefundMode ? '-' : ''}KES {item.subtotal.toLocaleString('en-US')}
                  </span>
                  <div className="flex items-center gap-1.5 bg-slate-50 rounded-xl p-1 border border-slate-100">
                    <button onClick={() => updateQuantity(item.batchId, -1)} className="h-7 w-7 flex items-center justify-center bg-white shadow-sm rounded-lg text-slate-600 hover:bg-slate-100 active:scale-95"><Minus className="h-3 w-3" /></button>
                    <span className="text-xs font-bold w-6 text-center text-slate-900">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.batchId, 1)} className="h-7 w-7 flex items-center justify-center bg-white shadow-sm rounded-lg text-slate-600 hover:bg-slate-100 active:scale-95"><Plus className="h-3 w-3" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 sm:p-4 bg-white border-t border-slate-200 shrink-0 shadow-[0_-4px_20px_rgba(0,0,0,0.03)] z-10">
            {!isRefundMode && (
              <div className="mb-3 lg:mb-4">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 lg:mb-2">Payment Method</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['Cash', 'M-Pesa', 'Card'] as const).map(method => (
                    <button key={method} onClick={() => setPaymentMethod(method)}
                      className={`flex flex-col items-center justify-center py-1.5 lg:py-2 px-2 rounded-xl border-2 transition-all ${paymentMethod === method ? 'border-[#366498] bg-[#366498]/10 text-[#366498]' : 'border-slate-100 text-slate-500 hover:bg-slate-50'}`}
                    >
                      {method === 'Cash' ? <Banknote className="h-4 w-4 mb-1" /> : method === 'M-Pesa' ? <Smartphone className="h-4 w-4 mb-1" /> : <CreditCard className="h-4 w-4 mb-1" />}
                      <span className="text-[11px] font-bold">{method}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!isRefundMode && paymentMethod === 'Cash' && (
              <div className="flex gap-2 mb-3 lg:mb-4">
                <div className="flex-1 relative">
                  <span className="absolute left-3 top-1.5 text-[9px] font-bold text-slate-400 uppercase">Tendered</span>
                  <input type="number" value={amountTendered} onChange={e => setAmountTendered(e.target.value)} placeholder="0.00" className="w-full pl-16 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:ring-1 focus:ring-[#366498] outline-none" />
                </div>
                {tendered > cartTotal && (
                  <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl py-1 px-3 flex flex-col justify-center text-right">
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Change Due</span>
                    <span className="text-sm font-black text-[#62C02A]">KES {changeDue.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1 mb-3 lg:mb-4 text-xs lg:text-sm">
              <div className="flex justify-between text-slate-500 font-medium"><span>Taxable Base Net</span><span>KES {taxableBaseNet.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></div>
              <div className="flex justify-between text-slate-500 font-medium"><span>KRA VAT (16%)</span><span>KES {cartTax.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></div>
              <div className="flex justify-between text-lg lg:text-xl font-black text-slate-900 pt-2 border-t border-slate-200 mt-2">
                <span>Total Paid</span>
                <span className={isRefundMode ? 'text-red-600' : 'text-[#62C02A]'}>KES {cartTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
            
            <button
              onClick={handleCheckout}
              disabled={cart.length === 0 || processing || isCashShort}
              className={`w-full py-3 lg:py-3.5 text-white text-sm font-bold rounded-2xl flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-lg disabled:opacity-50 disabled:cursor-not-allowed ${isRefundMode ? 'bg-red-500 hover:bg-red-600' : 'bg-[#62C02A] hover:bg-[#57ad25]'}`}
            >
              {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {processing ? 'Processing...' : isRefundMode ? 'Process Refund' : 'Complete Checkout'}
            </button>
          </div>
        </div>
      </div>

      {/* DYNAMIC RECEIPT OVERLAY */}
      {receipt && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 print:static print:bg-transparent print:p-0">
          <div className="bg-slate-100 border border-slate-300 rounded-3xl p-6 shadow-2xl w-full max-w-sm flex flex-col relative print:border-none print:shadow-none print:p-0 print:bg-white print:max-w-none print:w-auto">
            <div className="flex justify-between items-center mb-6 print:hidden">
              <div className="flex bg-slate-200 p-1 rounded-lg">
                <button onClick={() => setPaperSize('80mm')} className={`text-[10px] font-bold px-3 py-1.5 rounded-md transition-colors ${paperSize === '80mm' ? 'bg-[#1b2a4a] text-white' : 'text-slate-500'}`}>80mm Roll</button>
                <button onClick={() => setPaperSize('58mm')} className={`text-[10px] font-bold px-3 py-1.5 rounded-md transition-colors ${paperSize === '58mm' ? 'bg-[#1b2a4a] text-white' : 'text-slate-500'}`}>58mm Roll</button>
              </div>
              <button onClick={() => setReceipt(null)} className="text-slate-400 hover:text-slate-700 bg-white rounded-full p-1.5 shadow-sm border border-slate-200"><X className="h-5 w-5" /></button>
            </div>
            <div id="print-receipt-container" className="bg-white rounded-sm border border-slate-200 p-4 font-mono text-[11px] leading-tight text-black mx-auto overflow-hidden shadow-inner print:border-none print:shadow-none print:p-0" style={{ width: paperSize }}>
              <div className="text-center space-y-1 mb-4">
                <h1 className="font-extrabold text-[13px] uppercase tracking-wide">{receipt.businessName}</h1>
                <p className="font-bold text-[10px]">{receipt.branchName}</p>
                <p className="font-bold text-[11px] mt-3">{receipt.receiptNumber}</p>
                <p className="font-medium text-[10px]">{receipt.date} {receipt.time} Terminal 1</p>
              </div>
              
              <div className="flex justify-between font-medium text-[10px] border-b border-dashed border-black pb-2 mb-2">
                <div className="flex flex-col">
                  <span>Patient:</span>
                  <span>Served by:</span>
                </div>
                <div className="flex flex-col text-right font-bold">
                  <span>{receipt.customerName}</span>
                  <span>{receipt.cashierName}</span>
                </div>
              </div>

              {receipt.isRefund && <div className="text-center font-bold text-red-600 mb-2 uppercase tracking-widest text-[12px]">*** REFUND ***</div>}
              
              <div className="space-y-1.5 mb-3 border-b border-dashed border-black pb-3">
                {receipt.items.map((item, index) => (
                  <div key={index} className="flex justify-between items-start font-medium text-[10px]">
                    <div className="pr-2">
                      <p>{Math.abs(item.quantity)}x {item.medicineName}</p>
                    </div>
                    <div className="whitespace-nowrap text-right">
                      {item.subtotal < 0 ? '-' : ''}{Math.abs(item.subtotal).toLocaleString('en-US')}
                    </div>
                  </div>
                ))}
              </div>
              
              <div className="space-y-1 font-medium text-[10px] border-b border-dashed border-black pb-2 mb-2">
                <div className="flex justify-between"><span>Taxable Base Net:</span> <span>KES {receipt.taxableBase.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></div>
                <div className="flex justify-between"><span>KRA VAT (16%):</span> <span>KES {receipt.tax.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></div>
              </div>
              
              <div className="flex justify-between font-extrabold text-[12px] pb-2 border-b border-dashed border-black mb-2 uppercase">
                <span>TOTAL PAID:</span>
                <span>KES {receipt.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </div>
              
              <div className="space-y-1 font-medium text-[10px] border-b border-dashed border-black pb-3 mb-4">
                <div className="flex justify-between"><span>Tender Type:</span> <span className="uppercase font-bold">{receipt.method}</span></div>
                {receipt.method === 'Cash' && !receipt.isRefund && (
                  <>
                    <div className="flex justify-between"><span>Cash Tendered:</span> <span>KES {(receipt.amountTendered || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></div>
                    <div className="flex justify-between"><span>Change Returned:</span> <span>KES {(receipt.change || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></div>
                  </>
                )}
              </div>
              
              {/* Clean Pharmacy Return Policy */}
              <div className="text-center font-medium text-[9px] mt-4 opacity-80 leading-relaxed">
                Thank you for your visit. Please retain this receipt. For health and safety reasons, dispensed medications cannot be returned.
              </div>
            </div>
            
            <div className="flex gap-3 mt-6 print:hidden">
              <button onClick={() => window.print()} className="flex-1 py-3 bg-[#1b2a4a] text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-colors">
                <Printer className="h-4 w-4" /> Print ({paperSize})
              </button>
              <button onClick={() => setReceipt(null)} className="flex-1 py-3 bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors">
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}