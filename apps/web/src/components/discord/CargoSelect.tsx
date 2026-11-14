import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/cn'
import type { Cargo } from '@/lib/discord'

const corCargo = (n: number) => (n ? `#${n.toString(16).padStart(6, '0')}` : '#99aab5')

/** Ignora acento e maiúsculas: "soldado" acha "Soldado", "cabo" acha "Cabo PM". */
const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

type Opcao = { id: string; nome: string; cor: number | null }

const ALTURA_LISTA = 288

/**
 * Escolha de UM cargo com busca por nome (substitui o <select> nativo, que não filtra).
 * A lista abre num popover fixo na tela (não é cortada por cards com overflow) e funciona
 * pelo teclado: digitar filtra, ↑/↓ navegam, Enter escolhe, Esc fecha.
 */
export function CargoSelect({
  id,
  cargos,
  value,
  onChange,
  vazio = 'Nenhum cargo',
  placeholder,
  disabled,
  className,
  'aria-label': ariaLabel,
}: {
  id?: string
  cargos: Cargo[]
  value: string | null
  onChange: (cargoId: string | null) => void
  /** Texto da opção "sem cargo". null = não oferece essa opção (a caixa mostra o placeholder). */
  vazio?: string | null
  /** Texto da caixa quando nada está escolhido e não há opção "sem cargo". */
  placeholder?: string
  disabled?: boolean
  className?: string
  'aria-label'?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const [ativo, setAtivo] = useState(0)
  const [pos, setPos] = useState<{ left: number; top: number; width: number; acima: boolean } | null>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const painel = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const listaId = useId()

  const selecionado = cargos.find((c) => c.id === value)
  // Cargo salvo que sumiu do Discord: continua visível para não ser trocado em silêncio.
  const perdido = value && !selecionado ? value : null

  const opcoes = useMemo<Opcao[]>(() => {
    const termo = normalizar(busca.trim())
    const filtrados = cargos.filter((c) => !termo || normalizar(c.nome).includes(termo)).map((c) => ({ id: c.id, nome: c.nome, cor: c.cor }))
    return vazio !== null && !termo ? [{ id: '', nome: vazio, cor: null }, ...filtrados] : filtrados
  }, [busca, cargos, vazio])

  const posicionar = () => {
    const r = botao.current?.getBoundingClientRect()
    if (!r) return
    const abaixo = window.innerHeight - r.bottom
    const acima = abaixo < ALTURA_LISTA + 60 && r.top > abaixo
    setPos({ left: r.left, width: Math.max(r.width, 260), top: acima ? r.top - 6 : r.bottom + 6, acima })
  }

  const abrir = () => {
    if (disabled) return
    posicionar()
    setBusca('')
    const i = opcoes.findIndex((o) => o.id === (value ?? ''))
    setAtivo(Math.max(0, i))
    setAberto(true)
  }

  const fechar = (focarBotao = true) => {
    setAberto(false)
    if (focarBotao) botao.current?.focus()
  }

  const escolher = (o: Opcao | undefined) => {
    if (!o) return
    onChange(o.id || null)
    fechar()
  }

  useLayoutEffect(() => {
    if (aberto) campo.current?.focus()
  }, [aberto])

  // Acompanha rolagem/redimensionamento e fecha ao clicar fora.
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node
      if (!painel.current?.contains(alvo) && !botao.current?.contains(alvo)) fechar(false)
    }
    window.addEventListener('pointerdown', fora)
    window.addEventListener('resize', posicionar)
    window.addEventListener('scroll', posicionar, true)
    return () => {
      window.removeEventListener('pointerdown', fora)
      window.removeEventListener('resize', posicionar)
      window.removeEventListener('scroll', posicionar, true)
    }
  }, [aberto])

  // Mantém a opção ativa visível ao navegar pelo teclado.
  useEffect(() => {
    if (aberto) lista.current?.querySelector<HTMLElement>(`[data-i="${ativo}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [ativo, aberto])

  const teclaNoCampo = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setAtivo((i) => Math.min(opcoes.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setAtivo((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      escolher(opcoes[ativo])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      fechar()
    } else if (e.key === 'Tab') {
      fechar(false)
    }
  }

  const teclaNoBotao = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      abrir()
    }
  }

  const rotulo = selecionado?.nome ?? (perdido ? `Cargo indisponível (${perdido})` : (vazio ?? placeholder ?? 'Escolher cargo…'))
  const semCargo = !selecionado && !perdido

  return (
    <>
      <button
        ref={botao}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? listaId : undefined}
        disabled={disabled || cargos.length === 0}
        onClick={() => (aberto ? fechar() : abrir())}
        onKeyDown={teclaNoBotao}
        className={cn(
          'flex h-11 w-full min-w-0 items-center gap-2.5 rounded-[11px] border border-line bg-surface-2 px-3.5 text-left text-sm outline-none transition',
          'focus-visible:border-primary/60 focus-visible:ring-4 focus-visible:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-60',
          aberto && 'border-primary/60 ring-4 ring-primary/10',
          className,
        )}
      >
        {selecionado && <span className="size-2.5 shrink-0 rounded-full" style={{ background: corCargo(selecionado.cor) }} />}
        <span className={cn('min-w-0 flex-1 truncate', semCargo ? 'text-muted' : perdido ? 'text-[#f59e0b]' : 'text-ink')}>
          {cargos.length === 0 ? 'Nenhum cargo disponível' : rotulo}
        </span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted transition', aberto && 'rotate-180')} />
      </button>

      {aberto &&
        pos &&
        createPortal(
          <div
            ref={painel}
            style={{ left: pos.left, top: pos.top, width: pos.width, transform: pos.acima ? 'translateY(-100%)' : undefined }}
            className="fixed z-[70] overflow-hidden rounded-xl border border-line-strong bg-surface shadow-[0_18px_50px_-12px_rgba(0,0,0,0.75)]"
          >
            <div className="relative border-b border-line">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                ref={campo}
                type="search"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value)
                  setAtivo(0)
                }}
                onKeyDown={teclaNoCampo}
                placeholder={`Pesquisar entre ${cargos.length} cargos…`}
                aria-label="Pesquisar cargo pelo nome"
                aria-controls={listaId}
                aria-activedescendant={opcoes[ativo] ? `${listaId}-${ativo}` : undefined}
                autoComplete="off"
                className="h-11 w-full bg-transparent pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted/60"
              />
            </div>
            <ul ref={lista} id={listaId} role="listbox" aria-label={ariaLabel ?? 'Cargos'} className="overflow-y-auto overscroll-contain p-1.5" style={{ maxHeight: ALTURA_LISTA }}>
              {opcoes.map((o, i) => {
                const on = (value ?? '') === o.id
                return (
                  <li
                    key={o.id || '__vazio'}
                    id={`${listaId}-${i}`}
                    data-i={i}
                    role="option"
                    aria-selected={on}
                    onPointerMove={() => setAtivo(i)}
                    onClick={() => escolher(o)}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-sm',
                      i === ativo ? 'bg-white/6' : '',
                      on ? 'font-semibold text-ink' : o.id ? 'text-ink/85' : 'text-muted',
                    )}
                  >
                    {o.cor !== null ? <span className="size-2.5 shrink-0 rounded-full" style={{ background: corCargo(o.cor) }} /> : <span className="size-2.5 shrink-0" />}
                    <span className="min-w-0 flex-1 truncate">{o.nome}</span>
                    {on && <Check className="size-4 shrink-0 text-primary" />}
                  </li>
                )
              })}
              {opcoes.length === 0 && <li className="px-3 py-4 text-center text-xs text-muted">Nenhum cargo com “{busca.trim()}”.</li>}
            </ul>
          </div>,
          document.body,
        )}
    </>
  )
}
