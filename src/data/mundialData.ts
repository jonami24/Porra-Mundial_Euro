export type Signo = '1' | 'X' | '2' | ''

export interface PorcentajesPremios {
  primero: number
  segundo: number
  tercero: number
  cuarto: number
  quinto: number
}

export interface ConfiguracionEurocopa {
  nombreTorneo: string
  numSelecciones: number
  numGrupos: number
  selecciones: string[]
  goleadores: string[]
  porcentajesPremios: PorcentajesPremios
}

export interface PartidoPlantilla {
  id: string
  jornada: 1 | 2 | 3
  orden: number
  fecha: string
  hora: string
  grupo: string
  local: string
  visitante: string
  golesLocal?: number
  golesVisitante?: number
}

export interface PronosticoPartido {
  golesLocal: number | ''
  golesVisitante: number | ''
  signo: Signo
}

export interface GolesSeleccion {
  gf: number | ''
  gc: number | ''
}

export interface PronosticoEliminatorias {
  octavos: string[]
  cuartos: string[]
  semifinales: string[]
  tercero: string
  cuarto: string
  finalistas: [string, string]
  subcampeon: string
  campeon: string
}

export interface PronosticoExtras {
  masGoleada: string
  menosGoleada: string
  masGoleadora: string
  menosGoleadora: string
  balonOro: string
  botaOro: string
  guanteOro: string
}

export interface FichaPronostico {
  partidos: Record<string, PronosticoPartido>
  grupos: Record<string, string[]>
  eliminatorias: PronosticoEliminatorias
  golesSelecciones: Record<string, GolesSeleccion>
  goleadores: Record<string, number | ''>
  extras: PronosticoExtras
}

export interface ResultadosOficiales {
  grupos: Record<string, string[]>
  eliminatorias: PronosticoEliminatorias
  golesSelecciones: Record<string, GolesSeleccion>
  goleadores: Record<string, number | ''>
  extras: PronosticoExtras
}

export interface Participante {
  id: string
  nombre: string
  usuario: string
  password: string
  aprobado: boolean
  pagado?: boolean
  activado?: boolean
  codigoActivacion?: string
  codigoRecuperacion?: string
  enviado: boolean
  pronostico: FichaPronostico
}

export const PORCENTAJES_PREMIOS_DEFECTO: PorcentajesPremios = {
  primero: 54,
  segundo: 25,
  tercero: 14,
  cuarto: 3.5,
  quinto: 3.5,
}

export const PUNTOS_POR_DEFECTO = {
  partidoExacto: 5,
  partidoSigno: 2,
  grupo1Acierto: 2,
  grupo2Aciertos: 5,
  grupo4Aciertos: 10,
  octavos: 8,
  cuartos: 12,
  semifinales: 15,
  terceroCuarto: 20,
  final: 25,
  subcampeon: 30,
  campeon: 50,
  golesEquipo: 5,
  goleador: 10,
  extrasEquipo: 8,
  premioIndividual: 15,
  bonusMasResultados: 15,
  bonusMasSignos: 10,
} as const

export function crearListaHuecos(prefijo: string, cantidad: number): string[] {
  return Array.from({ length: cantidad }, (_, i) => `${prefijo} ${i + 1}`)
}

export const CONFIG_EUROCOPA_DEFECTO: ConfiguracionEurocopa = {
  nombreTorneo: 'Porra Eurocopa',
  numSelecciones: 24,
  numGrupos: 6,
  selecciones: crearListaHuecos('Selección', 24),
  goleadores: crearListaHuecos('Jugador', 16),
  porcentajesPremios: { ...PORCENTAJES_PREMIOS_DEFECTO },
}

export function obtenerLetrasGrupos(numGrupos = 6): string[] {
  const total = Math.max(1, Math.min(8, numGrupos))
  return Array.from({ length: total }, (_, i) => String.fromCharCode(65 + i))
}

export function obtenerSeleccionesPorConfig(
  config: ConfiguracionEurocopa
): string[] {
  const total = Math.max(2, config.numSelecciones || 24)
  const base = Array.isArray(config.selecciones) ? config.selecciones : []
  return Array.from({ length: total }, (_, i) => {
    const val = base[i]?.trim()
    return val ? val : `Selección ${i + 1}`
  })
}

export function obtenerGoleadoresPorConfig(
  config: ConfiguracionEurocopa
): string[] {
  const base = Array.isArray(config.goleadores) ? config.goleadores : []
  return Array.from({ length: 16 }, (_, i) => {
    const val = base[i]?.trim()
    return val ? val : `Jugador ${i + 1}`
  })
}

// Orden cronológico predefinido para Eurocopa (6 grupos A-F, 12 partidos por jornada).
// Ajústalo o rellénalo cuando tengas el calendario oficial.
export function obtenerPartidosIniciales(
  config: ConfiguracionEurocopa
): PartidoPlantilla[] {
  const selecciones = obtenerSeleccionesPorConfig(config)
  const letras = obtenerLetrasGrupos(config.numGrupos)
  const partidosPorJornada = Math.max(1, Math.floor(selecciones.length / 2))
  const resultado: PartidoPlantilla[] = []

  for (const jornada of [1, 2, 3] as const) {
    for (let idx = 0; idx < partidosPorJornada; idx++) {
      const grupoIdx = idx % letras.length
      const grupo = letras[grupoIdx]
      const baseEq = grupoIdx * 4
      const esSegundo = Math.floor(idx / letras.length) === 1

      let localIdx = baseEq
      let visitanteIdx = baseEq + 1
      if (jornada === 1) {
        localIdx = esSegundo ? baseEq + 2 : baseEq
        visitanteIdx = esSegundo ? baseEq + 3 : baseEq + 1
      } else if (jornada === 2) {
        localIdx = esSegundo ? baseEq + 1 : baseEq
        visitanteIdx = esSegundo ? baseEq + 3 : baseEq + 2
      } else {
        localIdx = esSegundo ? baseEq + 1 : baseEq + 3
        visitanteIdx = esSegundo ? baseEq + 2 : baseEq
      }

      const orden = idx + 1
      resultado.push({
        id: `j${jornada}_p${orden}`,
        jornada,
        orden,
        fecha: `Jornada ${jornada} · Partido ${orden}`,
        hora: '',
        grupo,
        local: selecciones[localIdx] ?? `Selección ${localIdx + 1}`,
        visitante:
          selecciones[visitanteIdx] ?? `Selección ${visitanteIdx + 1}`,
      })
    }
  }

  return resultado
}

export function calcularSignoDesdeMarcador(
  golesLocal: number | '',
  golesVisitante: number | ''
): Signo {
  if (golesLocal === '' || golesVisitante === '') return ''
  const gl = Number(golesLocal)
  const gv = Number(golesVisitante)
  if (Number.isNaN(gl) || Number.isNaN(gv)) return ''
  if (gl > gv) return '1'
  if (gl < gv) return '2'
  return 'X'
}

export function crearFichaVacia(
  config: ConfiguracionEurocopa
): FichaPronostico {
  const partidosInit = obtenerPartidosIniciales(config)
  const letras = obtenerLetrasGrupos(config.numGrupos)
  const selecciones = obtenerSeleccionesPorConfig(config)
  const goleadores = obtenerGoleadoresPorConfig(config)

  const partidos: Record<string, PronosticoPartido> = {}
  for (const p of partidosInit) {
    partidos[p.id] = { golesLocal: '', golesVisitante: '', signo: '' }
  }

  const grupos: Record<string, string[]> = {}
  for (const letra of letras) {
    grupos[letra] = ['', '', '', '']
  }

  const golesSelecciones: Record<string, GolesSeleccion> = {}
  for (const sel of selecciones) {
    golesSelecciones[sel] = { gf: '', gc: '' }
  }

  const golesJugadores: Record<string, number | ''> = {}
  for (const jug of goleadores) {
    golesJugadores[jug] = ''
  }

  return {
    partidos,
    grupos,
    eliminatorias: {
      octavos: Array.from({ length: 16 }, () => ''),
      cuartos: Array.from({ length: 8 }, () => ''),
      semifinales: Array.from({ length: 4 }, () => ''),
      tercero: '',
      cuarto: '',
      finalistas: ['', ''],
      subcampeon: '',
      campeon: '',
    },
    golesSelecciones,
    goleadores: golesJugadores,
    extras: {
      masGoleada: '',
      menosGoleada: '',
      masGoleadora: '',
      menosGoleadora: '',
      balonOro: '',
      botaOro: '',
      guanteOro: '',
    },
  }
}

export function crearResultadosOficialesVacios(
  config: ConfiguracionEurocopa
): ResultadosOficiales {
  const base = crearFichaVacia(config)
  return {
    grupos: base.grupos,
    eliminatorias: base.eliminatorias,
    golesSelecciones: base.golesSelecciones,
    goleadores: base.goleadores,
    extras: base.extras,
  }
}