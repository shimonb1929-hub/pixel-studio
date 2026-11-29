import { useState } from 'react'
import { cleanLink, shownLink } from '../editor/links.ts'
import { Dialog, Field } from './Dialog.tsx'
import { Button, inputClass } from './ui.tsx'
import { t } from '../i18n/i18n.ts'

interface LinkDialogProps {
  link: string | undefined
  // Null takes the link off.
  onDone: (link: string | null) => void
  onClose: () => void
}

// Link to a website: what is picked opens a web page, or writes an email, when it is clicked in
// the downloaded PDF or SVG.
export function LinkDialog({ link, onDone, onClose }: LinkDialogProps) {
  const [draft, setDraft] = useState(link ? shownLink(link) : '')
  const cleaned = cleanLink(draft)

  return (
    <Dialog
      title={t('Link to a website')}
      subtitle={t('When someone clicks it in the downloaded PDF, it opens the website or writes an email.')}
      submitLabel={t('Add the link')}
      submitDisabled={!cleaned}
      onSubmit={() => cleaned && onDone(cleaned)}
      onClose={onClose}
    >
      <Field
        label={t('Web address or email')}
        htmlFor="link-address"
        help={t('Like example.com, or an email address like name@example.com.')}
        note={draft.trim() && !cleaned ? <span className="text-danger">{t('That doesn’t look like a web address or an email.')}</span> : cleaned ? t('Opens {link}', { link: cleaned }) : undefined}
      >
        <input id="link-address" data-autofocus dir="ltr" className={inputClass} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="example.com" />
      </Field>
      {link && (
        <Button variant="ghost" className="h-8 px-2.5 text-[13px]" onClick={() => onDone(null)}>
          {t('Take the link off')}
        </Button>
      )}
    </Dialog>
  )
}
