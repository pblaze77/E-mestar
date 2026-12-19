import { useId, useState, type InputHTMLAttributes } from 'react'

/** Polje za lozinku s ikonom koja prikazuje ili skriva upisano. */
export function PasswordField({ label, ...input }: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'id'>) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const action = visible ? 'Sakrij lozinku' : 'Prikaži lozinku'
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input {...input} id={id} type={visible ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        {/* preventDefault ostavlja pokazivač u polju, pa se može nastaviti tipkati */}
        <button type="button" aria-label={action} title={action} onMouseDown={e => e.preventDefault()} onClick={() => setVisible(!visible)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
    </div>
  )
}
