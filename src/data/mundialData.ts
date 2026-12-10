export type ModoTorneo = 'mundial' | 'eurocopa' | 'personalizado'

export type Signo = '1' | 'X' | '2' | ''

export interface PorcentajesPremios {
  primero: number
  segundo: number
  tercero: number
  cuarto: number
  quinto: number
}

export interface ConfiguracionTorneo {
  modo: ModoTorneo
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
  dieciseisavos: string[]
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

export interface PartidoBaseCronologico {
  jornada: 1 | 2 | 3
  fecha: string
  hora: string
  grupo: string
  local: string
  visitante: string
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
  dieciseisavos: 5,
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

export const PREAJUSTES_TORNEO: Record<
  Exclude<ModoTorneo, 'personalizado'>,
  ConfiguracionTorneo
> = {
  mundial: {
    modo: 'mundial',
    nombreTorneo: 'Porra Mundial 2026',
    numSelecciones: 48,
    numGrupos: 12,
    selecciones: crearListaHuecos('Equipo', 48),
    goleadores: crearListaHuecos('Jugador', 16),
    porcentajesPremios: { ...PORCENTAJES_PREMIOS_DEFECTO },
  },
  eurocopa: {
    modo: 'eurocopa',
    nombreTorneo: 'Porra Eurocopa',
    numSelecciones: 24,
    numGrupos: 6,
    selecciones: crearListaHuecos('Equipo', 24),
    goleadores: crearListaHuecos('Jugador', 16),
    porcentajesPremios: { ...PORCENTAJES_PREMIOS_DEFECTO },
  },
}

export function obtenerLetrasGrupos(numGrupos: number): string[] {
  const total = Math.max(1, Math.min(16, numGrupos))
  return Array.from({ length: total }, (_, i) => String.fromCharCode(65 + i))
}

export function obtenerSeleccionesPorConfig(
  config: ConfiguracionTorneo
): string[] {
  const base = Array.isArray(config.selecciones) ? config.selecciones : []
  return Array.from({ length: config.numSelecciones }, (_, i) => {
    const val = base[i]?.trim()
    return val ? val : `Equipo ${i + 1}`
  })
}

export function obtenerGoleadoresPorConfig(
  config: ConfiguracionTorneo
): string[] {
  const base = Array.isArray(config.goleadores) ? config.goleadores : []
  return Array.from({ length: 16 }, (_, i) => {
    const val = base[i]?.trim()
    return val ? val : `Jugador ${i + 1}`
  })
}

function construirListaCronologicaPorJornadas(
  numSelecciones: number,
  numGrupos: number,
  selecciones: string[],
  bloquesCronologicos?: Array<{
    jornada: 1 | 2 | 3
    fecha: string
    hora: string
    grupo: string
    localIdx: number
    visitanteIdx: number
  }>
): PartidoPlantilla[] {
  const letras = obtenerLetrasGrupos(numGrupos)
  const partidosPorJornada = Math.max(1, Math.floor(numSelecciones / 2))
  const contadoresJornada: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 }
  const resultado: PartidoPlantilla[] = []

  if (bloquesCronologicos && bloquesCronologicos.length > 0) {
    for (const item of bloquesCronologicos) {
      contadoresJornada[item.jornada] += 1
      const orden = contadoresJornada[item.jornada]
      resultado.push({
        id: `j${item.jornada}_p${orden}`,
        jornada: item.jornada,
        orden,
        fecha: item.fecha,
        hora: item.hora,
        grupo: item.grupo,
        local: selecciones[item.localIdx] ?? `Equipo ${item.localIdx + 1}`,
        visitante:
          selecciones[item.visitanteIdx] ?? `Equipo ${item.visitanteIdx + 1}`,
      })
    }
    return resultado
  }

  const jornadas: Array<1 | 2 | 3> = [1, 2, 3]
  for (const jornada of jornadas) {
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
        fecha: `Día ${(jornada - 1) * 4 + (idx % 4) + 1}`,
        hora: '',
        grupo,
        local: selecciones[localIdx] ?? '',
        visitante: selecciones[visitanteIdx] ?? '',
      })
    }
  }

  return resultado
}

// Estructura cronológica predefinida para Mundial (48 equipos / 12 grupos):
// Reordena o sustituye estas filas cuando tengas el calendario oficial definitivo.
const CRONOLOGIA_MUNDIAL_BASE: Array<{
  jornada: 1 | 2 | 3
  fecha: string
  hora: string
  grupo: string
  localIdx: number
  visitanteIdx: number
}> = (() => {
  const filas: Array<{
    jornada: 1 | 2 | 3
    fecha: string
    hora: string
    grupo: string
    localIdx: number
    visitanteIdx: number
  }> = []
  const numGrupos = 12
  const partidosPorJornada = 24
  for (const jornada of [1, 2, 3] as const) {
    for (let i = 0; i < partidosPorJornada; i++) {
      const grupoIdx = i % numGrupos
      const grupo = String.fromCharCode(65 + grupoIdx)
      const baseEq = grupoIdx * 4
      const esSegundo = Math.floor(i / numGrupos) === 1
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
      filas.push({
        jornada,
        fecha: `Jornada ${jornada} · Orden ${i + 1}`,
        hora: '',
        grupo,
        localIdx,
        visitanteIdx,
      })
    }
  }
  return filas
})()

// Estructura cronológica predefinida para Eurocopa (24 equipos / 6 grupos):
// Reordena o sustituye estas filas cuando tengas el calendario oficial definitivo.
const CRONOLOGIA_EUROCOPA_BASE: Array<{
  jornada: 1 | 2 | 3
  fecha: string
  hora: string
  grupo: string
  localIdx: number
  visitanteIdx: number
}> = (() => {
  const filas: Array<{
    jornada: 1 | 2 | 3
    fecha: string
    hora: string
    grupo: string
    localIdx: number
    visitanteIdx: number
  }> = []
  const numGrupos = 6
  const partidosPorJornada = 12
  for (const jornada of [1, 2, 3] as const) {
    for (let i = 0; i < partidosPorJornada; i++) {
      const grupoIdx = i % numGrupos
      const grupo = String.fromCharCode(65 + grupoIdx)
      const baseEq = grupoIdx * 4
      const esSegundo = Math.floor(i / numGrupos) === 1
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
      filas.push({
        jornada,
        fecha: `Jornada ${jornada} · Orden ${i + 1}`,
        hora: '',
        grupo,
        localIdx,
        visitanteIdx,
      })
    }
  }
  return filas
})()

export function obtenerPartidosIniciales(
  config: ConfiguracionTorneo
): PartidoPlantilla[] {
  const selecciones = obtenerSeleccionesPorConfig(config)

  if (config.modo === 'mundial') {
    return construirListaCronologicaPorJornadas(
      config.numSelecciones,
      config.numGrupos,
      selecciones,
      CRONOLOGIA_MUNDIAL_BASE
    )
  }

  if (config.modo === 'eurocopa') {
    return construirListaCronologicaPorJornadas(
      config.numSelecciones,
      config.numGrupos,
      selecciones,
      CRONOLOGIA_EUROCOPA_BASE
    )
  }

  return construirListaCronologicaPorJornadas(
    config.numSelecciones,
    config.numGrupos,
    selecciones
  )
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

export function crearFichaVacia(config: ConfiguracionTorneo): FichaPronostico {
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
      dieciseisavos: Array.from({ length: 32 }, () => ''),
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
  config: ConfiguracionTorneo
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