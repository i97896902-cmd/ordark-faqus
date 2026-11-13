import React, { useState } from 'react';
import {
  HelpCircle,
  MessageCircle,
  Phone,
  Send,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  ShieldCheck,
  Headphones,
} from 'lucide-react';

interface FAQItem {
  q: string;
  a: string;
  category: string;
}

const FAQS: FAQItem[] = [
  {
    category: 'الطلبات والتوصيل',
    q: 'ما هي مواعيد وأوقات التوصيل في فاقوس؟',
    a: 'نعمل على مدار 24 ساعة يومياً داخل مدينة فاقوس والمناطق والقرى المحيطة بها بالتعاون مع شبكة مناديب أوردرك المعتمدين والمطاعم المفتوحة.',
  },
  {
    category: 'الطلبات والتوصيل',
    q: 'كم يستغرق وصول الطلب داخل فاقوس؟',
    a: 'متوسط وقت التوصيل في فاقوس يتراوح بين 20 إلى 35 دقيقة حسب وقت تجهيز المتجر للوجبة والمسافة.',
  },
  {
    category: 'الدفع والأموال',
    q: 'ما هي طرق الدفع المتاحة في أوردرك فاقوس؟',
    a: 'جميع الطلبات في منصة أوردرك فاقوس تُدفع كاش عند الاستلام فقط مباشرة لكابتن التوصيل عند استلام طلبك.',
  },
  {
    category: 'خدمة هاتلي',
    q: 'كيف تعمل خدمة «اطلب أي شيء من فاقوس» (هاتلي)؟',
    a: 'ببساطة تذهب لتبويب «اطلب أي شيء»، تكتب اسم المحل أو الصيدلية في فاقوس وتفاصيل المشتريات، وسيقوم أقرب كابتن توصيل بشرائها وإحضار الفاتورة الأصلية ومحاسبتك عليها بدقة مع رسوم توصيل رمزية.',
  },
  {
    category: 'الشكاوى والضمان',
    q: 'ماذا أفعل إذا كان الطلب ينقصه صنف أو غير مطابق؟',
    a: 'خدمة عملاء أوردرك معك دائماً! يمكنك إرسال شكوى فورية من هذه الصفحة أو عبر الواتساب وسنقوم فوراً بالتواصل مع المتجر وإرسال الصنف الناقص مجاناً أو تعويضك.',
  },
];

export const HelpSupportPage: React.FC = () => {

  // Active accordion FAQ
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Live Chat state
  const [chatMessages, setChatMessages] = useState<
    { sender: 'bot' | 'user'; text: string; time: string }[]
  >([
    {
      sender: 'bot',
      text: 'أهلاً بك في الدعم الفني المباشر لمنصة أوردرك فاقوس 🇪🇬! كيف أستطيع مساعدتك بخصوص طلبك اليوم؟',
      time: 'الآن',
    },
  ]);
  const [inputMsg, setInputMsg] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  // Ticket Form state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketOrderNumber, setTicketOrderNumber] = useState('');
  const [ticketDetails, setTicketDetails] = useState('');
  const [ticketSubmitted, setTicketSubmitted] = useState(false);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMsg.trim()) return;

    const userText = inputMsg.trim();
    const now = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

    setChatMessages((prev) => [...prev, { sender: 'user', text: userText, time: now }]);
    setInputMsg('');
    setIsTyping(true);

    // Realistic smart response
    setTimeout(() => {
      let reply = 'شكراً لتواصلك مع أوردرك فاقوس. لقد تم تسجيل استفسارك وجارٍ متابعته مع فريق العمليات والتوصيل.';

      const lower = userText.toLowerCase();
      if (lower.includes('تأخر') || lower.includes('تاخر') || lower.includes('فين الطلب') || lower.includes('أوردر')) {
        reply = 'نعتذر بشدة عن أي تأخير! يمكنك متابعة موقع المندوب لحظياً من صفحة «سجل طلباتي وتتبعها»، كما يمكنك الاتصال بكابتن التوصيل مباشرة بزر الهاتف في صفحة التتبع.';
      } else if (lower.includes('كاش') || lower.includes('فودافون') || lower.includes('انستاباي') || lower.includes('دفع')) {
        reply = 'طريقة الدفع المتاحة في أوردرك فاقوس هي الدفع كاش عند الاستلام فقط لكابتن التوصيل.';
      } else if (lower.includes('كوبون') || lower.includes('خصم') || lower.includes('كود')) {
        reply = 'يمكنك استخدام كود FACOUS20 للحصول على خصم 20%، أو كود FREE_DELIVERY للتوصيل المجاني من صفحة العروض!';
      } else if (lower.includes('شغل') || lower.includes('مندوب') || lower.includes('متجر') || lower.includes('انضم')) {
        reply = 'نسعد بانضمامك! يمكنك التقديم فوراً كمتجر أو كابتن توصيل في فاقوس من صفحة «انضم كشريك».';
      }

      setChatMessages((prev) => [...prev, { sender: 'bot', text: reply, time: now }]);
      setIsTyping(false);
    }, 1000);
  };

  const handleTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTicketSubmitted(true);
    setTimeout(() => {
      setTicketSubject('');
      setTicketOrderNumber('');
      setTicketDetails('');
    }, 1000);
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Hero Header */}
      <div className="bg-gradient-to-r from-brand via-brand to-paper rounded-[14px] p-6 sm:p-10 text-white relative overflow-hidden ">
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-warning-light text-ink">
            <Headphones className="w-3.5 h-3.5" />
            مركز مساعدة أوردرك فاقوس 24/7
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            كيف يمكننا مساعدتك اليوم؟
          </h1>
          <p className="text-xs sm:text-sm text-paper max-w-xl">
            فريق خدمة عملاء أوردرك في خدمتك على مدار الساعة لضمان أفضل تجربة توصيل في فاقوس ومحافظة الشرقية.
          </p>
        </div>
      </div>

      {/* Quick Direct Contact Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <a
          href="https://wa.me/201012345678"
          target="_blank"
          rel="noreferrer"
          className="bg-white rounded-[14px] p-5 border border-sand hover:border-brand hover: transition-all flex items-center gap-4 group"
        >
          <div className="w-12 h-12 rounded-[14px] bg-brand-light text-brand flex items-center justify-center shrink-0 group-hover:bg-brand group-hover:text-white transition-colors">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-ink">محادثة واتساب فورية</div>
            <div className="text-[13px] text-ink-muted">رد فوري من ممثلي خدمة العملاء</div>
            <div className="text-xs font-mono text-brand font-bold mt-1">01012345678</div>
          </div>
        </a>

        <a
          href="tel:01012345678"
          className="bg-white rounded-[14px] p-5 border border-sand hover:border-brand hover: transition-all flex items-center gap-4 group"
        >
          <div className="w-12 h-12 rounded-[14px] bg-sky-100 text-sky-700 flex items-center justify-center shrink-0 group-hover:bg-sky-600 group-hover:text-white transition-colors">
            <Phone className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-ink">الخط الساخن لفاقوس</div>
            <div className="text-[13px] text-ink-muted">متاح 24/7 طوال أيام الأسبوع</div>
            <div className="text-xs font-mono text-sky-700 font-bold mt-1">01012345678</div>
          </div>
        </a>

        <div className="bg-white rounded-[14px] p-5 border border-sand flex items-center gap-4">
          <div className="w-12 h-12 rounded-[14px] bg-warning-light text-warning flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-ink">ضمان أوردرك الذهبي</div>
            <div className="text-[13px] text-ink-muted">تعويض فوري لأي أوردر متأخر أو ناقص</div>
            <div className="text-xs text-warning font-bold mt-1">100% رضا مضمون</div>
          </div>
        </div>
      </div>

      {/* 2-Column: Live Chat Support + Report Ticket */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Live Chat Simulation */}
        <div className="bg-white rounded-[14px] border border-sand  flex flex-col h-[460px] overflow-hidden">
          <div className="p-4 bg-ink text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-white font-bold text-xs">
                م
              </div>
              <div>
                <div className="text-xs font-bold">مريم - خدمة عملاء أوردرك فاقوس</div>
                <div className="text-[13px] text-paper flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  متصلة الآن للمساعدة
                </div>
              </div>
            </div>
          </div>

          {/* Messages scroll */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-paper">
            {chatMessages.map((msg, i) => (
              <div
                key={i}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[80%] rounded-[14px] px-4 py-2.5 text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-brand text-white rounded-bl-none'
                      : 'bg-white border border-sand text-ink rounded-br-none '
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[13px] text-ink-muted mt-1 px-1">{msg.time}</span>
              </div>
            ))}
            {isTyping && (
              <div className="text-[13px] text-ink-muted italic">مريم تكتب الآن...</div>
            )}
          </div>

          {/* Chat input */}
          <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-sand flex gap-2">
            <input
              type="text"
              value={inputMsg}
              onChange={(e) => setInputMsg(e.target.value)}
              placeholder="اكتب استفسارك هنا وسنرد فوراً..."
              className="flex-1 px-4 py-2 bg-paper border border-sand rounded-[8px] text-xs focus:outline-none focus:border-brand focus:bg-white transition-all"
            />
            <button
              type="submit"
              className="p-2.5 bg-brand hover:bg-brand text-white rounded-[8px] transition-all"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Report Problem / Submit Ticket */}
        <div className="bg-white rounded-[14px] p-6 border border-sand  space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-warning" />
            <h2 className="text-base font-bold text-ink">تقديم شكوى أو الإبلاغ عن مشكلة بأوردر</h2>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed">
            إذا واجهت أي مشكلة في جودة الطعام أو صنف مفقود أو تعامل المندوب، أرسل تفاصيل المشكلة وسيتصل بك مسؤول الجودة خلال 10 دقائق.
          </p>

          {ticketSubmitted ? (
            <div className="p-6 bg-brand-light border border-brand rounded-[14px] text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-brand mx-auto" />
              <div className="text-sm font-bold text-brand">تم استلام شكواك بنجاح!</div>
              <p className="text-xs text-brand">
                رقم التذكرة: <span className="font-mono font-bold">TCK-FAQ-{Math.floor(1000 + Math.random() * 9000)}</span>. سيتم الاتصال بك هاتفياً لحل المشكلة فوراً.
              </p>
              <button
                type="button"
                onClick={() => setTicketSubmitted(false)}
                className="mt-2 text-xs font-bold text-brand underline"
              >
                إرسال بلاغ آخر
              </button>
            </div>
          ) : (
            <form onSubmit={handleTicketSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-ink block mb-1">
                  رقم الأوردر (اختياري)
                </label>
                <input
                  type="text"
                  value={ticketOrderNumber}
                  onChange={(e) => setTicketOrderNumber(e.target.value)}
                  placeholder="مثال: ORDK-2026-1234"
                  className="w-full px-3 py-2 bg-paper border border-sand rounded-[8px] text-xs focus:outline-none focus:border-brand focus:bg-white transition-all font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-ink block mb-1">
                  نوع المشكلة *
                </label>
                <select
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  className="w-full px-3 py-2 bg-paper border border-sand rounded-[8px] text-xs focus:outline-none focus:border-brand focus:bg-white transition-all"
                >
                  <option value="">اختر نوع المشكلة...</option>
                  <option value="missing_item">صنف ناقص في الأوردر</option>
                  <option value="wrong_item">صنف خاطئ أو غير مطابق للمواصفات</option>
                  <option value="late_delivery">تأخر غير مبرر في التوصيل</option>
                  <option value="quality">ملاحظة على جودة وتغليف الوجبة</option>
                  <option value="courier_conduct">ملاحظة على تعامل المندوب</option>
                  <option value="other">استفسار أو اقتراح عام</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-ink block mb-1">
                  تفاصيل المشكلة *
                </label>
                <textarea
                  required
                  rows={3}
                  value={ticketDetails}
                  onChange={(e) => setTicketDetails(e.target.value)}
                  placeholder="اكتب ما حدث بدقة لسرعة التحقيق والتعويض..."
                  className="w-full p-3 bg-paper border border-sand rounded-[8px] text-xs focus:outline-none focus:border-brand focus:bg-white transition-all"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-ink hover:bg-black text-white rounded-[8px] text-xs font-bold transition-all "
              >
                إرسال الشكوى لفريق الجودة
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Accordion FAQ Section */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-brand" />
          <h2 className="text-lg font-bold text-ink">الأسئلة الأكثر شيوعاً حول أوردرك فاقوس</h2>
        </div>

        <div className="bg-white rounded-[14px] border border-sand divide-y divide-sand overflow-hidden ">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;

            return (
              <div key={idx} className="transition-colors">
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full p-4 sm:p-5 text-start flex items-center justify-between gap-4 hover:bg-paper transition-colors"
                >
                  <span className="text-xs sm:text-sm font-bold text-ink">
                    {faq.q}
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-paper text-ink-muted flex items-center justify-center shrink-0">
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {isOpen && (
                  <div className="px-5 pb-5 text-xs text-ink-muted leading-relaxed bg-paper animate-in fade-in duration-150">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
