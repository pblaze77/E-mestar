import { Icon } from './icons'

/** Napredak kroz obrazac u koracima, sa strelicom za povratak. */
export function Steps({ step, of, onBack, disabled }: { step: number; of: number; onBack?: () => void; disabled?: boolean }) {
  return (
    <div className="steps-row">
      {onBack && <button type="button" className="back" aria-label="Prethodni korak" disabled={disabled} onClick={onBack}><Icon name="back" width={2.4} /></button>}
      <div className="steps" role="img" aria-label={`Korak ${step} od ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < step ? 'on' : ''} />)}</div>
    </div>
  )
}
