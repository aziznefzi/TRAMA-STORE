import { useEffect, useState } from 'react'
import AppIcon from '../components/common/AppIcon'
import FilterSelect from '../components/common/FilterSelect'
import FormField from '../components/common/FormField'
import StorefrontShell from '../components/store/StorefrontShell'
import { useStore } from '../context/StoreContext'
import { SUPPORT_TOPICS, TRAMA_CONTACT, UI_CLASSES } from '../data/catalog'

const CARE_NOTES = [
  {
    label: '01 / Delivery',
    title: 'Shipping & dispatch',
    detail: 'Complimentary shipping on orders $200 and up. Dispatched with tracked atelier packaging.',
  },
  {
    label: '02 / Fit',
    title: 'Sizing & garment notes',
    detail: 'Need exact shoulder, chest, or drape measurements before ordering? Include the piece name.',
  },
  {
    label: '03 / Exchanges',
    title: 'Returns & exchanges',
    detail: 'Unworn garments in original condition may be exchanged or returned within 14 days of receipt.',
  },
]

export default function SupportPage() {
  const { goHome } = useStore()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [topic, setTopic] = useState('Order & Delivery')
  const [orderNumber, setOrderNumber] = useState('')
  const [message, setMessage] = useState('')
  const [submittedData, setSubmittedData] = useState(null)
  const [copiedEmail, setCopiedEmail] = useState(false)
  const [copiedInquiry, setCopiedInquiry] = useState(false)

  useEffect(() => {
    document.title = 'Client Support — TRAMA'
  }, [])

  const copyText = async (text, onSuccess) => {
    try {
      await navigator.clipboard.writeText(text)
      onSuccess(true)
      window.setTimeout(() => onSuccess(false), 2200)
    } catch {
      onSuccess(false)
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim()
    const trimmedOrder = orderNumber.trim()
    const trimmedMessage = message.trim()
    if (!trimmedName || !trimmedEmail || trimmedMessage.length < 10) return

    const subjectParts = ['[TRAMA Support]', topic]
    if (trimmedOrder) subjectParts.push(`Order ${trimmedOrder}`)
    const subject = subjectParts.join(' · ')

    const bodyLines = [
      `Client Name: ${trimmedName}`,
      `Client Email: ${trimmedEmail}`,
      `Topic: ${topic}`,
      trimmedOrder ? `Order Reference: ${trimmedOrder}` : null,
      '',
      trimmedMessage,
    ].filter((line) => line !== null)

    const body = bodyLines.join('\n')
    const mailtoHref = `mailto:${TRAMA_CONTACT.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

    setSubmittedData({
      fullName: trimmedName,
      email: trimmedEmail,
      topic,
      orderNumber: trimmedOrder,
      message: trimmedMessage,
      subject,
      body,
      mailtoHref,
    })
  }

  const handleReset = () => {
    setSubmittedData(null)
    setFullName('')
    setEmail('')
    setTopic('Order & Delivery')
    setOrderNumber('')
    setMessage('')
    setCopiedInquiry(false)
  }

  return (
    <StorefrontShell>
      <section className="mx-auto max-w-[1800px] px-5 pt-8 pb-20 sm:px-10 lg:px-12 lg:pt-12 lg:pb-24">
        <button
          type="button"
          onClick={goHome}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted transition hover:text-ink"
        >
          <AppIcon name="arrowLeft" size={16} />
          Return to collection
        </button>

        <div className="mt-6 grid grid-cols-1 items-start gap-12 lg:grid-cols-[0.95fr_1.15fr] lg:gap-16">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold tracking-[.2em] text-earth uppercase">
              <span aria-hidden="true">✦</span> Client Care
            </p>
            <h1 className="mt-3 font-serif text-[clamp(3.1rem,5.2vw,5.4rem)] leading-[.88] font-medium tracking-[-.045em] text-ink">
              Client <em className="font-normal">Support</em>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-7 text-muted">
              Direct assistance from the TRAMA atelier for orders, sizing measurements, delivery
              updates, and garment care. We reply within one business day.
            </p>

            <div className="mt-10 divide-y divide-line border-y border-line">
              <div className="flex flex-wrap items-center justify-between gap-3 py-5">
                <div className="min-w-0">
                  <p className="text-xs tracking-[.16em] text-muted uppercase">Direct Email</p>
                  <a
                    href={`mailto:${TRAMA_CONTACT.email}`}
                    className="mt-1 inline-flex min-h-11 items-center gap-2.5 text-sm font-medium text-ink transition hover:text-earth"
                  >
                    <AppIcon name="mail" size={17} className="text-earth" />
                    <span className="break-all">{TRAMA_CONTACT.email}</span>
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(TRAMA_CONTACT.email, setCopiedEmail)}
                  className={UI_CLASSES.outline}
                  aria-label="Copy support email address"
                >
                  <AppIcon name={copiedEmail ? 'check' : 'copy'} size={15} />
                  {copiedEmail ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="py-5">
                <p className="text-xs tracking-[.16em] text-muted uppercase">Atelier Telephone</p>
                <a
                  href={TRAMA_CONTACT.phoneHref}
                  className="mt-1 inline-flex min-h-11 items-center gap-2.5 text-sm font-medium text-ink transition hover:text-earth"
                >
                  <AppIcon name="phone" size={17} className="text-earth" />
                  <span>{TRAMA_CONTACT.phoneDisplay}</span>
                </a>
                <p className="text-xs text-muted">{TRAMA_CONTACT.hours}</p>
              </div>

              <div className="py-5">
                <p className="text-xs tracking-[.16em] text-muted uppercase">Studio Desk</p>
                <p className="mt-2 text-sm text-ink">{TRAMA_CONTACT.location}</p>
                <p className="mt-1 text-xs text-muted">
                  Average response time: under 24 hours on business days.
                </p>
              </div>
            </div>

            <div className="mt-10 space-y-5">
              {CARE_NOTES.map((item) => (
                <div key={item.label} className="border-l border-line pl-4">
                  <p className="text-xs tracking-[.16em] text-earth uppercase">{item.label}</p>
                  <h2 className="mt-1 font-serif text-2xl font-medium text-ink">{item.title}</h2>
                  <p className="mt-1 text-sm leading-6 text-muted">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-line bg-paper p-6 sm:p-10">
            {submittedData ? (
              <div className="space-y-6">
                <div>
                  <p className="text-xs font-semibold tracking-[.18em] text-earth uppercase">
                    Inquiry Prepared
                  </p>
                  <h2 className="mt-2 font-serif text-4xl leading-tight text-ink">
                    Ready to send to our support team.
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    Open your email app below to send this message directly to{' '}
                    <span className="font-medium text-ink">{TRAMA_CONTACT.email}</span>, or copy the
                    formatted inquiry to paste into any mail client.
                  </p>
                </div>

                <dl className="divide-y divide-line border-y border-line text-sm">
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-muted">From</dt>
                    <dd className="font-medium text-ink">
                      {submittedData.fullName} ({submittedData.email})
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-muted">Topic</dt>
                    <dd className="text-ink">{submittedData.topic}</dd>
                  </div>
                  {submittedData.orderNumber && (
                    <div className="flex flex-wrap justify-between gap-2 py-3">
                      <dt className="text-muted">Order reference</dt>
                      <dd className="text-ink">{submittedData.orderNumber}</dd>
                    </div>
                  )}
                  <div className="py-3">
                    <dt className="text-muted">Message</dt>
                    <dd className="mt-1.5 whitespace-pre-line leading-6 text-ink">
                      {submittedData.message}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap gap-3">
                  <a href={submittedData.mailtoHref} className={`${UI_CLASSES.primary} flex-1`}>
                    <AppIcon name="mail" size={16} />
                    Open in Email App
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `To: ${TRAMA_CONTACT.email}\nSubject: ${submittedData.subject}\n\n${submittedData.body}`,
                        setCopiedInquiry,
                      )
                    }
                    className={UI_CLASSES.outline}
                  >
                    <AppIcon name={copiedInquiry ? 'check' : 'copy'} size={15} />
                    {copiedInquiry ? 'Copied' : 'Copy message'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="min-h-11 text-sm text-muted underline transition hover:text-ink"
                  >
                    Write another inquiry
                  </button>
                  <button
                    type="button"
                    onClick={goHome}
                    className="inline-flex min-h-11 items-center gap-2 text-sm text-ink transition hover:text-earth"
                  >
                    Return to store <AppIcon name="arrow" size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <p className="text-xs font-semibold tracking-[.18em] text-earth uppercase">
                    TRAMA / Message
                  </p>
                  <h2 className="mt-1 font-serif text-4xl leading-tight text-ink">
                    Write to the support desk
                  </h2>
                  <p className="mt-2 text-sm text-muted">
                    Share your question below and we will compose a direct inquiry to{' '}
                    <span className="text-ink">{TRAMA_CONTACT.email}</span>.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    label="Full Name"
                    name="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Nadia Mansour"
                    autoComplete="name"
                  />
                  <FormField
                    label="Email Address"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <span className="block text-sm text-ink">Topic</span>
                    <FilterSelect
                      name="Select topic"
                      value={topic}
                      onChange={setTopic}
                      options={SUPPORT_TOPICS}
                      bordered
                    />
                  </div>
                  <FormField
                    label="Order Number (optional)"
                    name="orderNumber"
                    required={false}
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="e.g. #TR-1049"
                  />
                </div>

                <label className="block text-sm text-ink">
                  How can we help?
                  <textarea
                    name="message"
                    required
                    minLength={10}
                    maxLength={1000}
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Include garment name, size, order number, or delivery details…"
                    className={`${UI_CLASSES.input} mt-2 py-2.5 leading-relaxed`}
                  />
                  <span className="mt-1.5 flex justify-between text-xs text-muted">
                    <span>Minimum 10 characters</span>
                    <span>{message.trim().length} / 1000</span>
                  </span>
                </label>

                <button type="submit" className={`${UI_CLASSES.primary} w-full`}>
                  <AppIcon name="support" size={17} />
                  Prepare Support Inquiry
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </StorefrontShell>
  )
}
