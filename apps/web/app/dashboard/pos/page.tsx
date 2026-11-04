'use client';

import { useState, useEffect, JSX, useRef } from 'react';

interface Medicine {
  id: number;
  medicineName?: string;
  name?: string;
  price?: number | string;
}

interface Batch {
  id: number;
  medicineId?: number;
  medicine_id?: number;
  batchNumber?: string;
  batch_number?: string;
  currentQuantity?: number;
  current_quantity?: number;
  sellingPrice?: number | string;
  purchaseCost?: string;
  medicineName?: string;
  sku?: string; // Used for Barcode Scanning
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
  tax: number;
  method: string;
  amountTendered?: number;
  change?: number;
  mpesaPhone?: string;
  date: string;
  cashierName: string;
  isRefund: boolean;
}

export default function POSPage(): JSX.Element {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'M-Pesa' | 'Card'>('M-Pesa');
  
  // Advanced POS States
  const [amountTendered, setAmountTendered] = useState<string>('');
  const [mpesaPhone, setMpesaPhone] = useState<string>('');
  const [isRefundMode, setIsRefundMode] = useState<boolean>(false);
  
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cashierName, setCashierName] = useState<string>('Admin Cashier');
  
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        if (userObj.name) setCashierName(userObj.name);
      } catch (e) {}
    }

    const fetchData = async () => {
      try {
        const [medRes, batchRes] = await Promise.all([
          fetch('https://smartcare-flame-seven.vercel.app/api/medicines', { 
            headers: { 'x-tenant-id': '1', 'x-branch-id': '1', 'x-terminal-id': '1' } 
          }),
          fetch('https://smartcare-flame-seven.vercel.app/api/inventory/batches', { 
            headers: { 'x-tenant-id': '1', 'x-branch-id': '1', 'x-terminal-id': '1' } 
          })
        ]);
        
        const medsJson = await medRes.json();
        const bthsJson = await batchRes.json();

        setMedicines(Array.isArray(medsJson) ? medsJson : medsJson.data || medsJson.medicines || []);
        setBatches(Array.isArray(bthsJson) ? bthsJson : bthsJson.data || bthsJson.batches || []);
      } catch (error) {
        console.error('Error fetching POS data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const getMedicineName = (batch: Batch, safeMedicines: Medicine[]) => {
    const medId = batch.medicineId || batch.medicine_id;
    const med = safeMedicines.find(m => String(m.id) === String(medId));
    return batch.medicineName || med?.medicineName || med?.name || `Unnamed Medicine`;
  };

  const getPlaceholderImage = (name: string): string => `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=f1f5f9&color=64748b&size=200`;

  const addToCart = (batch: Batch) => {
    const medId = batch.medicineId || batch.medicine_id || 1;
    const batchNum = batch.batchNumber || batch.batch_number || 'N/A';
    const qty = batch.currentQuantity ?? batch.current_quantity ?? 0;
    
    // Allow adding out-of-stock items if in Refund Mode
    if (qty <= 0 && !isRefundMode) return;

    const safeMeds = Array.isArray(medicines) ? medicines : [];
    const medicine = safeMeds.find(m => String(m.id) === String(medId));
    const medName = getMedicineName(batch, safeMeds);
    const unitPrice = parseFloat((batch.sellingPrice ?? medicine?.price ?? 250).toString());

    const existing = cart.find(item => item.batchId === batch.id);
    const imgUrl = `/${medName}.jpg`;

    if (existing) {
      if (existing.quantity >= qty && !isRefundMode) return;
      setCart(cart.map(item => 
        item.batchId === batch.id 
          ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * unitPrice }
          : item
      ));
    } else {
      setCart([...cart, {
        batchId: batch.id,
        medicineId: Number(medId),
        medicineName: medName,
        batchNumber: batchNum,
        quantity: 1,
        unitPrice: unitPrice,
        subtotal: unitPrice,
        imageUrl: imgUrl
      }]);
    }
  };

  // Barcode Scanner Handler
  const handleBarcodeScan = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchQuery) {
      const match = availableBatches.find(b => 
        b.batchNumber?.toLowerCase() === searchQuery.toLowerCase() || 
        b.sku?.toLowerCase() === searchQuery.toLowerCase() ||
        b.id.toString() === searchQuery
      );
      if (match) {
        addToCart(match);
        setSearchQuery('');
      }
    }
  };

  const removeFromCart = (batchId: number) => {
    setCart(cart.filter(item => item.batchId !== batchId));
  };

  const updateQuantity = (batchId: number, delta: number) => {
    setCart(cart.map(item => {
      if (item.batchId === batchId) {
        const newQty = item.quantity + delta;
        if (newQty <= 0) return null;
        return { ...item, quantity: newQty, subtotal: newQty * item.unitPrice };
      }
      return item;
    }).filter(Boolean) as CartItem[]);
  };

  // Calculations
  const rawSubtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
  const cartSubtotal = isRefundMode ? -Math.abs(rawSubtotal) : rawSubtotal;
  const cartTax = cartSubtotal * 0.16;
  const cartTotal = cartSubtotal + cartTax;
  
  const tendered = parseFloat(amountTendered) || 0;
  const changeDue = paymentMethod === 'Cash' && tendered > cartTotal && !isRefundMode ? tendered - cartTotal : 0;

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (paymentMethod === 'Cash' && tendered < cartTotal && !isRefundMode) {
      alert('Amount tendered cannot be less than the total amount.');
      return;
    }
    
    setProcessing(true);

    const receiptNum = `REC-${Date.now()}`;
    const payload = {
      receiptNumber: receiptNum,
      totalAmount: cartTotal,
      paymentMethod: paymentMethod.toLowerCase(),
      cashierName: cashierName,
      isRefund: isRefundMode,
      mpesaPhone: paymentMethod === 'M-Pesa' ? mpesaPhone : undefined,
      items: cart.map(item => ({
        medicineId: item.medicineId,
        batchId: item.batchId,
        quantity: isRefundMode ? -item.quantity : item.quantity,
        unitPrice: item.unitPrice,
        subtotal: isRefundMode ? -item.subtotal : item.subtotal
      }))
    };

    try {
      // API call (simulated or real)
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/pos/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tenant-id': '1', 'x-branch-id': '1', 'x-terminal-id': '1' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Checkout failed: ${await response.text()}`);
      }
      
      const now = new Date();
      setReceipt({
        receiptNumber: receiptNum,
        items: [...cart],
        total: Math.abs(cartTotal),
        subtotal: Math.abs(cartSubtotal),
        tax: Math.abs(cartTax),
        method: paymentMethod,
        amountTendered: tendered,
        change: changeDue,
        mpesaPhone,
        date: `${now.toLocaleDateString('en-US')}, ${now.toLocaleTimeString('en-US', { hour12: true })}`,
        cashierName,
        isRefund: isRefundMode
      });
      
      // Reset State
      setCart([]);
      setAmountTendered('');
      setMpesaPhone('');
      setIsRefundMode(false);
      
      setTimeout(() => { window.print(); }, 300);

    } catch (error) {
      console.error('Checkout error:', error);
      alert('Checkout failed. Please check your backend connection.');
    } finally {
      setProcessing(false);
    }
  };

  const safeBatches = Array.isArray(batches) ? batches : [];
  const safeMedicines = Array.isArray(medicines) ? medicines : [];
  
  const availableBatches = safeBatches.filter(b => {
    if ((b.currentQuantity ?? b.current_quantity ?? 0) <= 0 && !isRefundMode) return false;
    if (!searchQuery) return true;
    
    const medName = getMedicineName(b, safeMedicines);
    const batchNum = b.batchNumber || b.batch_number || '';
    const sku = b.sku || '';
    
    return medName.toLowerCase().includes(searchQuery.toLowerCase()) || 
           batchNum.toLowerCase().includes(searchQuery.toLowerCase()) ||
           sku.toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <>
      <style jsx global>{`
        @media print {
          @page { margin: 0; size: auto; }
          body { background: white !important; }
        }
      `}</style>

      {/* Main Container - Strict Heights prevent full page scrolling */}
      <div className="w-full h-[calc(100vh-4rem)] flex flex-col lg:flex-row bg-white overflow-hidden print:hidden">
        
        {/* Left Column: Products (Independent Scroll) */}
        <div className="flex-1 flex flex-col min-h-0 border-r border-gray-200 order-1">
          
          {/* Top Bar: Search & Actions */}
          <div className="p-3 sm:p-4 bg-white border-b border-gray-100 shrink-0 flex flex-col sm:flex-row gap-3 justify-between items-center z-10">
            <div className="relative w-full lg:max-w-md">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              </span>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Scan Barcode, SKU, or Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleBarcodeScan}
                className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-medium focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all shadow-sm"
              />
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <button 
                onClick={() => setIsRefundMode(!isRefundMode)}
                className={`flex-1 sm:flex-none px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${isRefundMode ? 'bg-red-100 text-red-700 border border-red-300' : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'}`}
              >
                {isRefundMode ? '🔴 Refund Mode Active' : 'Return / Refund'}
              </button>
              <button className="flex-1 sm:flex-none px-4 py-2.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 transition-all">
                Reconcile Day
              </button>
            </div>
          </div>

          {/* Product Grid Area */}
          <div className="flex-1 overflow-y-auto p-4 bg-gray-50/50">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
              {loading ? (
                <p className="col-span-full text-center text-gray-500 py-16 font-medium">Loading inventory...</p>
              ) : availableBatches.length === 0 ? (
                <p className="col-span-full text-center text-gray-500 py-16 font-medium">No stock found.</p>
              ) : (
                availableBatches.map(batch => {
                  const medName = getMedicineName(batch, safeMedicines);
                  const qty = batch.currentQuantity ?? batch.current_quantity ?? 0;
                  const medId = batch.medicineId || batch.medicine_id;
                  const med = safeMedicines.find(m => String(m.id) === String(medId));
                  const itemPrice = parseFloat((batch.sellingPrice ?? med?.price ?? 250).toString());
                  const imgSrc = `/${encodeURIComponent(medName)}.jpg`;

                  return (
                    <div key={batch.id} 
                      onClick={() => addToCart(batch)}
                      className={`bg-white border rounded-2xl p-3 cursor-pointer transition-all flex flex-col group relative ${isRefundMode ? 'hover:border-red-500 border-gray-200' : 'hover:border-emerald-500 border-gray-200'}`}
                    >
                      <div className="h-24 sm:h-28 w-full mb-2 flex items-center justify-center bg-gray-50 rounded-xl overflow-hidden group-hover:bg-emerald-50/20 transition-colors">
                        <img 
                          src={imgSrc} alt={medName} 
                          className="h-full w-full object-cover transition-transform group-hover:scale-105" 
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            if (!target.src.includes('ui-avatars.com')) target.src = getPlaceholderImage(medName);
                          }}
                        />
                      </div>
                      <h3 className="font-bold text-gray-900 truncate text-[13px] sm:text-sm">{medName}</h3>
                      <p className="text-[11px] font-bold text-gray-500 mb-2">Stock: <span className={qty > 0 ? 'text-emerald-500' : 'text-red-500'}>{qty}</span></p>
                      
                      <div className="flex justify-between items-center mt-auto">
                        <span className="text-[13px] sm:text-sm font-black text-gray-900">KES {itemPrice.toFixed(2)}</span>
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-sm transition-colors ${isRefundMode ? 'bg-red-50 text-red-600 group-hover:bg-red-500 group-hover:text-white' : 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-500 group-hover:text-white'}`}>
                          {isRefundMode ? '-' : '+'}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Cart Panel (Fixed width on Desktop, fixed height on Mobile) */}
        <div className="h-[45%] lg:h-full w-full lg:w-[380px] xl:w-[420px] flex flex-col min-h-0 bg-white shadow-2xl z-20 shrink-0 order-2">
          
          {/* Cart Header */}
          <div className={`px-5 py-3.5 text-white flex items-center justify-between shrink-0 ${isRefundMode ? 'bg-[#4a1c1c]' : 'bg-[#0a2e1d]'}`}>
            <div className="flex items-center gap-2">
              <svg className={`w-5 h-5 ${isRefundMode ? 'text-red-400' : 'text-emerald-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <h2 className="text-[16px] font-bold tracking-wide">{isRefundMode ? 'Refund Order' : 'Current Order'}</h2>
            </div>
            <span className="px-2 py-0.5 bg-white/10 text-[11px] font-bold rounded-full">{cart.length} items</span>
          </div>
          
          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-gray-50/50">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <div className="w-14 h-14 rounded-full bg-white border border-gray-100 flex items-center justify-center mb-3 text-gray-300 shadow-sm">
                  <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                </div>
                <p className="text-[14px] font-bold text-gray-700">{isRefundMode ? 'No items to refund' : 'Cart is empty'}</p>
              </div>
            ) : cart.map(item => (
              <div key={item.batchId} className="flex gap-3 items-center p-2.5 bg-white border border-gray-100 rounded-xl shadow-sm">
                <img src={item.imageUrl} alt={item.medicineName} className="w-10 h-10 rounded-md object-cover bg-gray-50 border border-gray-100 shrink-0" 
                  onError={(e) => { 
                    const target = e.target as HTMLImageElement;
                    if (!target.src.includes('ui-avatars.com')) target.src = getPlaceholderImage(item.medicineName); 
                  }}
                />
                <div className="flex-1 min-w-0 pr-1">
                  <p className="font-bold text-gray-900 text-[12px] truncate">{item.medicineName}</p>
                  <p className="text-[10px] text-gray-500">KES {item.unitPrice.toFixed(2)}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`font-black text-[12px] ${isRefundMode ? 'text-red-600' : 'text-gray-900'}`}>
                    {isRefundMode ? '-' : ''}KES {item.subtotal.toFixed(2)}
                  </span>
                  <div className="flex items-center bg-gray-50 border border-gray-200 rounded p-0.5">
                    <button onClick={() => updateQuantity(item.batchId, -1)} className="w-4 h-4 flex items-center justify-center font-bold text-gray-600 text-xs">-</button>
                    <span className="text-[10px] font-bold px-1.5">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.batchId, 1)} className="w-4 h-4 flex items-center justify-center font-bold text-gray-600 text-xs">+</button>
                  </div>
                </div>
                <button onClick={() => removeFromCart(item.batchId)} className="text-gray-400 hover:text-red-500 rounded-full w-5 h-5 flex items-center justify-center font-bold shrink-0 ml-1 text-base">×</button>
              </div>
            ))}
          </div>

          {/* Checkout & Payment Area */}
          <div className="p-4 bg-white border-t border-gray-200 shrink-0 space-y-3">
            
            {/* Payment Methods */}
            {!isRefundMode && (
              <div className="grid grid-cols-3 gap-2">
                {(['Cash', 'M-Pesa', 'Card'] as const).map(method => (
                  <button
                    key={method} onClick={() => setPaymentMethod(method)}
                    className={`py-1.5 text-[12px] font-bold rounded-lg border transition-all ${paymentMethod === method ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-500' : 'bg-white border-gray-200 text-gray-600'}`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            )}

            {/* Dynamic Payment Inputs */}
            {!isRefundMode && paymentMethod === 'Cash' && (
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <span className="absolute left-2.5 top-2 text-[11px] font-bold text-gray-400">Tendered</span>
                  <input type="number" value={amountTendered} onChange={e => setAmountTendered(e.target.value)} placeholder="0.00" className="w-full pl-16 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded text-sm font-bold focus:ring-1 focus:ring-emerald-500 outline-none" />
                </div>
                {tendered > cartTotal && (
                  <div className="flex-1 bg-gray-50 border border-gray-200 rounded py-1.5 px-3 flex flex-col justify-center">
                    <span className="text-[9px] font-bold text-gray-400 uppercase">Change Due</span>
                    <span className="text-[12px] font-black text-emerald-600">KES {changeDue.toFixed(2)}</span>
                  </div>
                )}
              </div>
            )}

            {!isRefundMode && paymentMethod === 'M-Pesa' && (
              <div className="relative">
                <span className="absolute left-2.5 top-2 text-[11px] font-bold text-gray-400">Phone No.</span>
                <input type="tel" value={mpesaPhone} onChange={e => setMpesaPhone(e.target.value)} placeholder="07XX XXX XXX" className="w-full pl-20 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded text-sm font-bold focus:ring-1 focus:ring-emerald-500 outline-none" />
              </div>
            )}

            {/* Totals */}
            <div className="space-y-1 text-[12px]">
              <div className="flex justify-between text-gray-500 font-medium">
                <span>Subtotal</span>
                <span>KES {cartSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-500 font-medium">
                <span>Tax (16%)</span>
                <span>KES {cartTax.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-gray-200 text-[18px] font-black text-gray-900">
              <span>Total</span>
              <span className={isRefundMode ? 'text-red-600' : 'text-emerald-600'}>KES {cartTotal.toFixed(2)}</span>
            </div>
            
            {/* Action Button */}
            <button 
              onClick={handleCheckout}
              disabled={cart.length === 0 || processing || (!isRefundMode && paymentMethod === 'Cash' && tendered < cartTotal)}
              className={`w-full text-white py-3 rounded-xl font-bold text-[14px] shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${isRefundMode ? 'bg-red-500 hover:bg-red-600' : 'bg-[#52c484] hover:bg-[#46ac73]'}`}
            >
              {processing ? 'Processing...' : isRefundMode ? 'Process Refund' : 'Complete Checkout'}
            </button>
          </div>
        </div>
      </div>

      {/* Printable Receipt Overlay (Remains functionally the same, styled for POS printers) */}
      {receipt && (
        <div className="hidden print:flex fixed inset-0 bg-white z-[9999] justify-center pt-8 text-[#0f172a] font-sans text-xs">
          <div className="w-full max-w-[300px]">
            <div className="text-center mb-4">
              <h1 className="text-lg font-black tracking-widest uppercase">SMARTCARE</h1>
              <p className="text-gray-600 mt-1">123 Business Avenue, Nairobi</p>
              <p className="text-gray-600">Tel: +254 795 707 823</p>
            </div>

            <div className="border-y border-dashed border-gray-300 py-2 mb-4 space-y-1 font-mono">
              <div className="flex justify-between"><span className="text-gray-500">Order:</span> <span>{receipt.receiptNumber}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Cashier:</span> <span>{receipt.cashierName}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Date:</span> <span>{receipt.date}</span></div>
              {receipt.isRefund && <div className="text-center font-bold text-red-600 mt-2">** REFUND RECEIPT **</div>}
            </div>

            <div className="space-y-3 mb-4 font-mono">
              {receipt.items.map((item, index) => (
                <div key={index} className="flex justify-between items-start leading-tight">
                  <div className="pr-2">
                    <p className="font-bold">{item.medicineName}</p>
                    <p className="text-gray-500 text-[10px]">
                      {Math.abs(item.quantity)} x {item.unitPrice.toLocaleString('en-KE')}
                    </p>
                  </div>
                  <div className="font-bold whitespace-nowrap">
                    {item.subtotal < 0 ? '-' : ''}{Math.abs(item.subtotal).toLocaleString('en-KE')}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-dashed border-gray-300 pt-2 space-y-1 font-mono">
              <div className="flex justify-between text-gray-500"><span>Subtotal</span> <span>{receipt.subtotal.toLocaleString('en-KE', { minimumFractionDigits: 2 })}</span></div>
              <div className="flex justify-between text-gray-500"><span>Tax (16%)</span> <span>{receipt.tax.toLocaleString('en-KE', { minimumFractionDigits: 2 })}</span></div>
            </div>

            <div className="flex justify-between items-center py-2 border-y border-gray-300 my-2 font-black text-base font-mono">
              <span>TOTAL</span>
              <span>{receipt.isRefund ? '-' : ''}{receipt.total.toLocaleString('en-KE', { minimumFractionDigits: 2 })}</span>
            </div>

            <div className="space-y-1 font-mono text-[10px]">
              <div className="flex justify-between"><span>Method:</span> <span className="font-bold uppercase">{receipt.method}</span></div>
              {receipt.method === 'Cash' && !receipt.isRefund && (
                <>
                  <div className="flex justify-between"><span>Tendered:</span> <span>{(receipt.amountTendered || 0).toLocaleString('en-KE', { minimumFractionDigits: 2 })}</span></div>
                  <div className="flex justify-between"><span>Change:</span> <span>{(receipt.change || 0).toLocaleString('en-KE', { minimumFractionDigits: 2 })}</span></div>
                </>
              )}
            </div>

            <div className="text-center font-bold mt-6 pt-4 border-t border-gray-300 font-mono text-[10px]">
              {receipt.isRefund ? 'Refund Processed' : 'Thank you for your business!'}
            </div>
          </div>
        </div>
      )}
    </>
  );
}