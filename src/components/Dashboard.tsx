import { useState } from 'react';
import { 
  BarChart3, Calendar, CreditCard, DollarSign, 
  TrendingUp, Search, Bell, Settings, FileText, 
  Package, ShoppingBag, Users, ChevronLeft, ChevronRight,
  Menu, X, Sparkles, RefreshCw, Smartphone, Monitor
} from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, LineChart, Line 
} from 'recharts';

// داده‌های نمونه برای نمودار جریان نقدینگی
const cashFlowData = [
  { name: 'فروردین', نقدینگی: 450, نقدشوندگی: 350 },
  { name: 'اردیبهشت', نقدینگی: 390, نقدشوندگی: 520 },
  { name: 'خرداد', نقدینگی: 710, نقدشوندگی: 610 },
  { name: 'تیر', نقدینگی: 550, نقدشوندگی: 480 },
  { name: 'مرداد', نقدینگی: 680, نقدشوندگی: 750 },
];

// داده‌های نمونه برای نرخ‌های زنده ارز و تتر
const fxData = [
  { time: '10:00', usd: 59000, eur: 64200, teth: 60100 },
  { time: '11:00', usd: 59200, eur: 64800, teth: 60150 },
  { time: '12:00', usd: 59400, eur: 65400, teth: 60200 },
  { time: '13:00', usd: 59800, eur: 66400, teth: 60100 },
];

// داده‌های آخرین فاکتورها
const invoices = [
  { id: '۳۳۲۲۷۴۵', customer: 'سطیال ودی', date: '۱۳۴۷/۱۷/۲۴', amount: '۴۴۰,۰۰۰,۰۰۰', status: 'تسویه شده', statusColor: 'bg-green-500/10 text-green-400 border border-green-500/20' },
  { id: '۳۳۲۲۲۴۴', customer: 'منصر صهانی خفیف', date: '۱۳۴۷/۱۷/۲۴', amount: '۱,۴۵۰,۰۰۰,۰۰۰', status: 'در انتظار سررسید', statusColor: 'bg-amber-500/10 text-amber-400 border border-amber-500/20' },
  { id: '۳۳۲۴۴۴۴', customer: 'ماجاکان مجای', date: '۱۳۴۷/۱۷/۲۴', amount: '۷۴۰,۰۰۰,۰۰۰', status: 'تسویه شده', statusColor: 'bg-green-500/10 text-green-400 border border-green-500/20' },
];

export interface DashboardProps {
  onNavigate?: (module: string) => void;
  onQuickInvoice?: () => void;
}

export default function Dashboard({ onNavigate, onQuickInvoice }: DashboardProps = {}) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<'responsive' | 'mobile_preview'>('responsive');

  const handleNav = (mod: string) => {
    if (onNavigate) {
      onNavigate(mod);
    }
  };

  const handleF2 = () => {
    if (onQuickInvoice) {
      onQuickInvoice();
    } else if (onNavigate) {
      onNavigate('invoices');
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#0f1115] text-gray-200 font-sans antialiased selection:bg-orange-500 selection:text-white">
      {/* نوار بالای داشبورد برای کنترل شبیه‌ساز دستگاه */}
      <div className="bg-[#14171d]/90 backdrop-blur-md border-b border-[#222731] px-4 py-2 flex items-center justify-between text-xs text-gray-400">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-orange-400" />
          <span className="font-semibold text-white">طراحی رفرنس Billion.co</span>
          <span className="hidden sm:inline text-gray-500">|</span>
          <span className="hidden sm:flex items-center gap-1.5 text-gray-400">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>نرخ زنده و همگام‌سازی لحظه‌ای</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 bg-[#1a1e25] border border-[#2b323e] p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setPreviewMode('responsive')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-all ${
              previewMode === 'responsive'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-gray-400 hover:text-white'
            }`}
            title="نمای تطبیق‌پذیر دسکتاپ"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>دسکتاپ</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('mobile_preview')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-all ${
              previewMode === 'mobile_preview'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'text-gray-400 hover:text-white'
            }`}
            title="شبیه‌ساز قاب موبایل (مطابق اسکرین‌شات رفرنس)"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>قاب موبایل</span>
          </button>
        </div>
      </div>

      {previewMode === 'mobile_preview' ? (
        /* شبیه‌ساز قاب موبایل آیفون مطابق تصویر رفرنس */
        <div className="flex justify-center items-center py-8 px-4 bg-[#0a0c10]">
          <div className="w-[390px] h-[844px] bg-[#0f1115] border-[6px] border-[#222731] rounded-[48px] overflow-hidden shadow-2xl relative flex flex-col">
            {/* ناچ بالای موبایل */}
            <div className="h-6 bg-[#0f1115] flex items-center justify-between px-6 pt-2 shrink-0">
              <span className="text-[11px] font-bold text-white">12:22</span>
              <div className="w-20 h-3 bg-black rounded-full" />
              <div className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-white/80" />
                <span className="text-[10px] text-white">5G</span>
              </div>
            </div>

            {/* بدنه اسکرول‌شونده موبایل */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* هدر موبایل */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-orange-600 flex items-center justify-center font-bold text-white text-xs">
                    B
                  </div>
                  <div>
                    <h2 className="font-bold text-xs text-white">Billion.co</h2>
                    <p className="text-[8px] text-gray-500">Apex Corporate ERP</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-[#1e232b] border border-[#2b323e] px-2 py-0.5 rounded-full text-[9px] text-green-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  <span>P2P فعال</span>
                </div>
              </div>

              {/* جستجو موبایل */}
              <div className="flex items-center gap-2 bg-[#1a1e25] border border-[#262c37] rounded-xl px-2.5 py-1.5">
                <Search className="w-3.5 h-3.5 text-gray-500" />
                <input
                  type="text"
                  placeholder="جستجوی هوشمند (Ctrl+K)"
                  className="bg-transparent border-none outline-none text-[11px] text-gray-300 w-full placeholder:text-gray-500"
                />
              </div>

              {/* شبکه ۲در۲ کارت‌های KPI در موبایل */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-2.5">
                  <div className="flex justify-between items-center text-[9px] text-gray-400 mb-1">
                    <span>موجودی نقد</span>
                    <CreditCard className="w-3 h-3 text-orange-400" />
                  </div>
                  <div className="text-[12px] font-bold text-white leading-tight">۵۴,۸۲۰ م</div>
                  <div className="text-[8px] text-green-400 mt-1">در انتظار ۲۲,۸۲۰</div>
                </div>
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-2.5">
                  <div className="flex justify-between items-center text-[9px] text-gray-400 mb-1">
                    <span>چک‌های سررسید</span>
                    <FileText className="w-3 h-3 text-orange-400" />
                  </div>
                  <div className="text-[12px] font-bold text-white leading-tight">۱۲,۶۵۰ م</div>
                  <div className="text-[8px] text-amber-400 mt-1">در انتظار ۱,۲۰۰</div>
                </div>
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-2.5">
                  <div className="flex justify-between items-center text-[9px] text-gray-400 mb-1">
                    <span>ارزش انبار</span>
                    <Package className="w-3 h-3 text-orange-400" />
                  </div>
                  <div className="text-[12px] font-bold text-white leading-tight">۳۸,۹۰۰ م</div>
                  <div className="text-[8px] text-cyan-400 mt-1">۱,۱۸۰٪ انتظار</div>
                </div>
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-2.5">
                  <div className="flex justify-between items-center text-[9px] text-gray-400 mb-1">
                    <span>سود خالص</span>
                    <TrendingUp className="w-3 h-3 text-orange-400" />
                  </div>
                  <div className="text-[12px] font-bold text-white leading-tight">۸,۴۲۰ م</div>
                  <div className="text-[8px] text-emerald-400 mt-1">۸,۴۲۰ انتظار</div>
                </div>
              </div>

              {/* نمودار جریان نقدینگی در موبایل */}
              <div className="bg-[#14171d] border border-[#222731] rounded-xl p-3">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-bold text-white">جریان نقدینگی</span>
                  <span className="text-[9px] text-gray-400 bg-[#1a1e25] px-1.5 py-0.5 rounded">تاریخ شمسی ⌵</span>
                </div>
                <div className="h-28 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={cashFlowData} margin={{ top: 5, right: 5, left: 5, bottom: 0 }}>
                      <Area type="monotone" dataKey="نقدینگی" stroke="#e0533c" strokeWidth={2} fill="#e0533c" fillOpacity={0.2} />
                      <Area type="monotone" dataKey="نقدشوندگی" stroke="#3b82f6" strokeWidth={2} fill="#3b82f6" fillOpacity={0.2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* تقویم چک‌ها در موبایل */}
              <div className="bg-[#14171d] border border-[#222731] rounded-xl p-3">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[11px] font-bold text-white">سررسید چک‌ها (۳۰ روزه)</span>
                  <div className="flex gap-1 text-gray-400">
                    <ChevronRight className="w-3 h-3" />
                    <ChevronLeft className="w-3 h-3" />
                  </div>
                </div>
                <div className="grid grid-cols-6 gap-1 text-center text-[8px] text-gray-400 mb-1">
                  <div>مو</div><div>فرو</div><div>خود</div><div>دوت</div><div>ریار</div><div>آماره</div>
                </div>
                <div className="grid grid-cols-6 gap-1 text-center text-[9px]">
                  {Array.from({ length: 30 }, (_, i) => {
                    const day = i + 1;
                    const isAlert = day === 15;
                    const isSelected = day === 22;
                    return (
                      <div
                        key={day}
                        className={`py-1 rounded border ${
                          isAlert
                            ? 'bg-red-500/20 border-red-500/40 text-red-400 font-bold'
                            : isSelected
                              ? 'bg-orange-500/20 border-orange-500/40 text-orange-400 font-bold'
                              : 'bg-[#1a1e25] border-transparent text-gray-300'
                        }`}
                      >
                        {day}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* نرخ‌های زنده ارز و تتر در موبایل */}
              <div className="bg-[#14171d] border border-[#222731] rounded-xl p-3">
                <span className="text-[11px] font-bold text-white mb-2 block">نرخ‌های زنده ارز و تتر</span>
                <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
                  <div className="bg-[#1a1e25] p-1.5 rounded-lg border border-[#262c37]">
                    <div className="text-[8px] text-gray-400">USD 🇺🇸</div>
                    <div className="font-bold text-white">۵۹,۸۰۰</div>
                  </div>
                  <div className="bg-[#1a1e25] p-1.5 rounded-lg border border-[#262c37]">
                    <div className="text-[8px] text-gray-400">EUR 🇪🇺</div>
                    <div className="font-bold text-white">۶۶,۴۰۰</div>
                  </div>
                  <div className="bg-[#1a1e25] p-1.5 rounded-lg border border-[#262c37]">
                    <div className="text-[8px] text-gray-400">AED 🇦🇪</div>
                    <div className="font-bold text-white">۱۶,۳۰۰</div>
                  </div>
                  <div className="bg-[#1a1e25] p-1.5 rounded-lg border border-[#262c37]">
                    <div className="text-[8px] text-emerald-400">USDT ₮</div>
                    <div className="font-bold text-emerald-400">۶۰,۱۰۰</div>
                  </div>
                </div>
              </div>

              {/* دکمه ثبت سریع فاکتور در موبایل */}
              <button
                type="button"
                onClick={handleF2}
                className="w-full py-2.5 bg-[#e0533c] hover:bg-[#cf4832] text-white font-bold text-xs rounded-xl shadow-lg shadow-red-950/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>ثبت سریع فاکتور (F2)</span>
              </button>
            </div>

            {/* نوار ناوبری پایین در شبیه‌ساز موبایل */}
            <div className="h-14 bg-[#14171d] border-t border-[#222731] flex items-center justify-around px-2 shrink-0 text-[10px] text-gray-400">
              <button type="button" onClick={() => handleNav('dashboard')} className="flex flex-col items-center text-orange-400">
                <BarChart3 className="w-4 h-4" />
                <span>داشبورد</span>
              </button>
              <button type="button" onClick={() => handleNav('treasury')} className="flex flex-col items-center hover:text-white">
                <CreditCard className="w-4 h-4" />
                <span>مالی</span>
              </button>
              <button type="button" onClick={() => handleNav('inventory')} className="flex flex-col items-center hover:text-white">
                <Package className="w-4 h-4" />
                <span>انبار</span>
              </button>
              <button type="button" onClick={() => handleNav('parties')} className="flex flex-col items-center hover:text-white">
                <Users className="w-4 h-4" />
                <span>اشخاص</span>
              </button>
              <button type="button" onClick={() => setIsMobileMenuOpen(true)} className="flex flex-col items-center hover:text-white">
                <Menu className="w-4 h-4" />
                <span>منوها</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* نمای دسکتاپ و تطبیق‌پذیر پیش‌فرض */
        <div className="flex min-h-screen">
          {/* سایدبار دسکتاپ */}
          <aside className="hidden lg:flex flex-col w-64 bg-[#14171d] border-l border-[#222731] p-4 flex-shrink-0">
            <div className="flex items-center gap-3 px-2 py-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-600 to-red-500 flex items-center justify-center font-bold text-white text-lg shadow-lg shadow-orange-900/20">
                B
              </div>
              <div>
                <h1 className="font-bold text-white text-sm">Billion.co</h1>
                <p className="text-[10px] text-gray-500 mt-0.5">Holoo Apex Corporate ERP</p>
              </div>
            </div>

            <nav className="space-y-1.5 flex-1">
              <button
                type="button"
                onClick={() => handleNav('dashboard')}
                className="flex items-center gap-3 w-full px-4 py-3 rounded-xl bg-[#1e232b] text-orange-400 font-medium text-xs transition-all cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                <span>تحلیل و گزارش</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('treasury')}
                className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 hover:bg-[#1a1e25] hover:text-white text-xs transition-all cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>مالی و خزانه</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('invoices')}
                className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 hover:bg-[#1a1e25] hover:text-white text-xs transition-all cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>فروش و بازرگانی</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('inventory')}
                className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 hover:bg-[#1a1e25] hover:text-white text-xs transition-all cursor-pointer"
              >
                <Package className="w-4 h-4" />
                <span>انبار و کالا</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('parties')}
                className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 hover:bg-[#1a1e25] hover:text-white text-xs transition-all cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>طرف‌های حساب</span>
              </button>
              <button
                type="button"
                onClick={() => handleNav('settings')}
                className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 hover:bg-[#1a1e25] hover:text-white text-xs transition-all cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>سازمان و تنظیمات</span>
              </button>
            </nav>

            <div className="mt-auto pt-4 border-t border-[#222731]">
              <button
                type="button"
                onClick={handleF2}
                className="w-full py-3 bg-[#e0533c] hover:bg-[#cf4832] active:scale-[0.98] text-white font-medium text-xs rounded-xl transition-all shadow-md shadow-red-950/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>ثبت سریع فاکتور (F2)</span>
              </button>
            </div>
          </aside>

          {/* محتوای اصلی */}
          <main className="flex-1 flex flex-col overflow-x-hidden">
            {/* هدر بالایی */}
            <header className="bg-[#14171d] border-b border-[#222731] h-16 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-40">
              <div className="flex items-center gap-3 lg:gap-4">
                <button 
                  type="button"
                  onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                  className="lg:hidden p-2 text-gray-400 hover:text-white hover:bg-[#1e232b] rounded-lg transition-all cursor-pointer"
                >
                  <Menu className="w-5 h-5" />
                </button>
                
                <div className="flex items-center gap-2 bg-[#1e232b] border border-[#2b323e] px-3 py-1.5 rounded-full text-[10px] text-green-400 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                  <span>همگام‌سازی P2P فعال</span>
                </div>
                
                <span className="hidden sm:inline text-xs text-gray-500 font-medium">۱۲:۲۲</span>
              </div>

              {/* نوار جستجو */}
              <div className="hidden md:flex items-center gap-2 bg-[#1a1e25] border border-[#262c37] rounded-xl px-3 py-1.5 w-80 focus-within:border-orange-500/50 transition-all">
                <Search className="w-4 h-4 text-gray-500" />
                <input 
                  type="text" 
                  placeholder="جستجوی هوشمند (Ctrl+K)" 
                  className="bg-transparent border-none outline-none text-xs text-gray-300 w-full placeholder:text-gray-500"
                />
              </div>

              <div className="flex items-center gap-3">
                <h2 className="hidden lg:block text-xs font-semibold text-white">
                  Billion.co <span className="text-gray-500 font-normal">(Holoo Apex Corporate ERP)</span>
                </h2>
                <button type="button" disabled aria-label="اعلان‌ها در این پیش‌نمایش غیرفعال است" className="relative p-2 text-gray-400 hover:text-white hover:bg-[#1e232b] rounded-lg transition-all cursor-not-allowed opacity-60">
                  <Bell className="w-4 h-4" />
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-red-500 rounded-full" />
                </button>
                <div className="w-8 h-8 rounded-full border border-[#2b323e] overflow-hidden bg-gray-800">
                  <img src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80" alt="Avatar" className="w-full h-full object-cover" />
                </div>
              </div>
            </header>

            {/* بدنه داشبورد */}
            <div className="p-4 lg:p-6 space-y-6">
              
              {/* کارت‌های KPI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                
                {/* کارت ۱ */}
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-4 relative overflow-hidden group hover:border-orange-500/20 transition-all">
                  <div className="flex justify-between items-start mb-2">
                    <div className="text-[11px] text-gray-400">موجودی نقد و بانک</div>
                    <div className="p-1.5 bg-[#1a1e25] rounded-lg text-orange-400">
                      <CreditCard className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-lg font-bold text-white tracking-wide">۵۴,۸۲۰,۰۰۰,۰۰۰ ریال</div>
                  <div className="mt-2 text-[10px] text-red-400 flex items-center gap-1">
                    <DollarSign className="w-3 h-3" />
                    <span>در انتظار ۲۳,۸۲۰ ریال</span>
                  </div>
                </div>

                {/* کارت ۲ */}
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-4 relative overflow-hidden group hover:border-orange-500/20 transition-all">
                  <div className="flex justify-between items-start mb-2">
                    <div className="text-[11px] text-gray-400">چک‌های سررسید</div>
                    <div className="p-1.5 bg-[#1a1e25] rounded-lg text-orange-400">
                      <FileText className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-lg font-bold text-white tracking-wide">۱۲,۶۵۰,۰۰۰,۰۰۰ ریال</div>
                  <div className="mt-2 text-[10px] text-red-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>در انتظار ۱,۴۰۰ ریال</span>
                  </div>
                </div>

                {/* کارت ۳ */}
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-4 relative overflow-hidden group hover:border-orange-500/20 transition-all">
                  <div className="flex justify-between items-start mb-2">
                    <div className="text-[11px] text-gray-400">ارزش انبار (یخ و پارچه)</div>
                    <div className="p-1.5 bg-[#1a1e25] rounded-lg text-orange-400">
                      <Package className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-lg font-bold text-white tracking-wide">۳۸,۹۰۰,۰۰۰,۰۰۰ ریال</div>
                  <div className="mt-2 text-[10px] text-red-400 flex items-center gap-1">
                    <span>در انتظار ۱,۱۸۰٪ ریال</span>
                  </div>
                </div>

                {/* کارت ۴ */}
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-4 relative overflow-hidden group hover:border-orange-500/20 transition-all">
                  <div className="flex justify-between items-start mb-2">
                    <div className="text-[11px] text-gray-400">سود خالص ماه جاری</div>
                    <div className="p-1.5 bg-[#1a1e25] rounded-lg text-orange-400">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-lg font-bold text-white tracking-wide">۸,۴۲۰,۰۰۰,۰۰۰ ریال</div>
                  <div className="mt-2 text-[10px] text-red-400 flex items-center gap-1">
                    <span>در انتظار ۸,۴۶۰ ریال</span>
                  </div>
                </div>

              </div>

              {/* بخش نمودار و تقویم چک‌ها */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                
                {/* نمودار جریان نقدینگی */}
                <div className="lg:col-span-2 bg-[#14171d] border border-[#222731] rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xs font-semibold text-white flex items-center gap-2">
                      <span className="w-1.5 h-3 bg-orange-500 rounded-full" />
                      جریان نقدینگی و نقدشوندگی
                    </h3>
                    <div className="flex items-center gap-2">
                      <select className="bg-[#1a1e25] border border-[#2b323e] rounded-lg text-[10px] text-gray-300 px-2 py-1 outline-none">
                        <option>تاریخ شمسی</option>
                      </select>
                      <select className="bg-[#1a1e25] border border-[#2b323e] rounded-lg text-[10px] text-gray-300 px-2 py-1 outline-none">
                        <option>وضعیت</option>
                      </select>
                    </div>
                  </div>

                  <div className="h-64 w-full" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={cashFlowData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorCash" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#e0533c" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#e0533c" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorLiq" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#222731" opacity={0.4} />
                        <XAxis dataKey="name" stroke="#525866" fontSize={10} tickLine={false} />
                        <YAxis stroke="#525866" fontSize={10} tickLine={false} orientation="right" />
                        <Tooltip contentStyle={{ backgroundColor: '#1e232b', borderColor: '#2b323e', borderRadius: '8px', fontSize: '11px', color: '#fff' }} />
                        <Area type="monotone" dataKey="نقدینگی" stroke="#e0533c" strokeWidth={2.5} fillOpacity={1} fill="url(#colorCash)" />
                        <Area type="monotone" dataKey="نقدشوندگی" stroke="#3b82f6" strokeWidth={2.5} fillOpacity={1} fill="url(#colorLiq)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* تقویم ۳۰ روزه چک‌های صیادی */}
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="text-xs font-semibold text-white">سررسید چک‌های صیادی (۳۰ روزه)</h3>
                    <div className="flex items-center gap-1.5">
                      <button type="button" disabled aria-label="ماه قبل در پیش‌نمایش غیرفعال است" className="p-1 rounded text-gray-500 cursor-not-allowed opacity-50"><ChevronRight className="w-3.5 h-3.5" /></button>
                      <button type="button" disabled aria-label="ماه بعد در پیش‌نمایش غیرفعال است" className="p-1 rounded text-gray-500 cursor-not-allowed opacity-50"><ChevronLeft className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>

                  <div className="grid grid-cols-6 gap-1.5 text-center text-[10px] text-gray-400 border-b border-[#222731] pb-1.5">
                    <div>مو</div><div>فرو</div><div>خود</div><div>دوت</div><div>ریار</div><div>آماره</div>
                  </div>

                  <div className="grid grid-cols-6 gap-1.5 mt-2 text-center text-[10px]">
                    {Array.from({ length: 30 }, (_, i) => {
                      const day = i + 1;
                      const isAlert = day === 15;
                      const isSelected = day === 22;
                      return (
                        <div 
                          key={day} 
                          className={`py-1.5 rounded-lg border transition-all cursor-pointer
                            ${isAlert ? 'bg-red-500/20 border-red-500/40 text-red-400 font-bold' : 
                              isSelected ? 'bg-orange-500/20 border-orange-500/40 text-orange-400 font-bold' : 
                              'bg-[#1a1e25] border-transparent text-gray-300 hover:border-[#2b323e]'}`}
                        >
                          {day}
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>

              {/* بخش جدول فاکتورها و نرخ‌های زنده ارز */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                
                {/* جدول آخرین فاکتورها */}
                <div className="lg:col-span-2 bg-[#14171d] border border-[#222731] rounded-xl p-4">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xs font-semibold text-white">آخرین فاکتورهای صادر شده</h3>
                    <button type="button" onClick={() => handleNav('invoices')} className="text-[10px] text-orange-400 hover:underline cursor-pointer">مشاهده همه</button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead>
                        <tr className="text-gray-500 border-b border-[#222731]">
                          <th className="pb-2 font-medium">شماره فاکتور</th>
                          <th className="pb-2 font-medium">طرف حساب</th>
                          <th className="pb-2 font-medium">تاریخ شمسی</th>
                          <th className="pb-2 font-medium">مبلغ کل (ریال)</th>
                          <th className="pb-2 font-medium">وضعیت</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222731]/50">
                        {invoices.map((inv, idx) => (
                          <tr key={idx} className="hover:bg-[#1a1e25]/50 transition-colors">
                            <td className="py-2.5 text-gray-300 font-mono">{inv.id}</td>
                            <td className="py-2.5 text-white">{inv.customer}</td>
                            <td className="py-2.5 text-gray-400">{inv.date}</td>
                            <td className="py-2.5 text-white font-medium">{inv.amount}</td>
                            <td className="py-2.5">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] ${inv.statusColor}`}>
                                {inv.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* نرخ‌های زنده ارز و تتر */}
                <div className="bg-[#14171d] border border-[#222731] rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-white mb-3">نرخ‌های زنده ارز و تتر (Live FX)</h3>
                    
                    <div className="space-y-2.5">
                      <div className="flex justify-between items-center text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-xs">🇺🇸</span>
                          <span className="text-gray-300">USD (دلار)</span>
                        </div>
                        <span className="font-bold text-white">۵۹,۸۰۰ ریال</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-xs">🇪🇺</span>
                          <span className="text-gray-300">EUR (یورو)</span>
                        </div>
                        <span className="font-bold text-white">۶۶,۴۰۰ ریال</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-xs">🇦🇪</span>
                          <span className="text-gray-300">AED (درهم)</span>
                        </div>
                        <span className="font-bold text-white">۱۶,۳۰۰ ریال</span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-xs">🟢</span>
                          <span className="text-gray-300">USDT (تتر)</span>
                        </div>
                        <span className="font-bold text-emerald-400">۶۰,۱۰۰ ریال</span>
                      </div>
                    </div>
                  </div>

                  <div className="h-20 mt-3" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={fxData}>
                        <Line type="monotone" dataKey="usd" stroke="#e0533c" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="teth" stroke="#10b981" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

              </div>

            </div>
          </main>
        </div>
      )}

      {/* منوی موبایل (Drawer) */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)} />
          <div className="relative w-64 bg-[#14171d] p-4 flex flex-col h-full border-l border-[#222731]">
            <div className="flex justify-between items-center mb-6">
              <span className="font-bold text-white text-sm">Billion.co</span>
              <button type="button" onClick={() => setIsMobileMenuOpen(false)} className="p-1 text-gray-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            
            <nav className="space-y-1.5 flex-1">
              <button type="button" onClick={() => { handleNav('dashboard'); setIsMobileMenuOpen(false); }} className="flex items-center gap-3 w-full px-4 py-3 rounded-xl bg-[#1e232b] text-orange-400 text-xs cursor-pointer">
                <BarChart3 className="w-4 h-4" /><span>تحلیل و گزارش</span>
              </button>
              <button type="button" onClick={() => { handleNav('treasury'); setIsMobileMenuOpen(false); }} className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 text-xs cursor-pointer">
                <CreditCard className="w-4 h-4" /><span>مالی و خزانه</span>
              </button>
              <button type="button" onClick={() => { handleNav('invoices'); setIsMobileMenuOpen(false); }} className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 text-xs cursor-pointer">
                <ShoppingBag className="w-4 h-4" /><span>فروش و بازرگانی</span>
              </button>
              <button type="button" onClick={() => { handleNav('inventory'); setIsMobileMenuOpen(false); }} className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 text-xs cursor-pointer">
                <Package className="w-4 h-4" /><span>انبار و کالا</span>
              </button>
              <button type="button" onClick={() => { handleNav('settings'); setIsMobileMenuOpen(false); }} className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-gray-400 text-xs cursor-pointer">
                <Settings className="w-4 h-4" /><span>سازمان و تنظیمات</span>
              </button>
            </nav>

            <button
              type="button"
              onClick={() => { handleF2(); setIsMobileMenuOpen(false); }}
              className="w-full py-3 bg-[#e0533c] text-white font-medium text-xs rounded-xl flex items-center justify-center gap-2 mt-auto cursor-pointer"
            >
              <FileText className="w-4 h-4" /><span>ثبت سریع فاکتور (F2)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
