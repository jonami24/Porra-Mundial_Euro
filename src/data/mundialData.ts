export type Signo = '' | '1' | 'X' | '2'

export interface PronosticoPartido {
  golesLocal: number | ''
  golesVisitante: number | ''
  signo: Signo
}

export interface GolesEquipo {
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

export interface PronosticosExtras {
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
  golesSelecciones: Record<string, GolesEquipo>
  goleadores: Record<string, number | ''>
  extras: PronosticosExtras
}

export interface ResultadosOficiales {
  grupos: Record<string, string[]>
  eliminatorias: PronosticoEliminatorias
  golesSelecciones: Record<string, GolesEquipo>
  goleadores: Record<string, number | ''>
  extras: PronosticosExtras
}

export interface PartidoPlantilla {
  id: string
  orden: number
  jornada: 1 | 2 | 3
  fecha: string
  hora: string
  grupo: string
  local: string
  visitante: string
  golesLocal?: number
  golesVisitante?: number
}

export interface Participante {
  id: string
  nombre: string
  usuario: string
  password: string
  aprobado: boolean
  activado: boolean
  pagado: boolean
  codigoActivacion: string
  codigoRecuperacion: string
  enviado: boolean
  pronostico: FichaPronostico
}

export interface PorcentajesPremios {
  primero: number
  segundo: number
  tercero: number
  cuarto: number
  quinto: number
}

export interface ConfiguracionEurocopa {
  nombreTorneo: string
  numGrupos: number
  seleccionesPorGrupo: number
  gruposConfig: Record<string, [string, string, string, string]>
  selecciones: string[]
  goleadores: string[]
  porcentajesPremios: PorcentajesPremios
}

export const PUNTOS_POR_DEFECTO = {
  partidoExacto: 5,
  partidoSigno: 2,
  grupo1Acierto: 2,
  grupo2Aciertos: 6,
  grupo4Aciertos: 15,
  octavos: 8,
  cuartos: 12,
  semifinales: 15,
  terceroCuarto: 10,
  final: 18,
  subcampeon: 20,
  campeon: 30,
  golesEquipo: 4,
  goleador: 6,
  extrasEquipo: 8,
  premioIndividual: 15,
  bonusMasResultados: 15,
  bonusMasSignos: 15,
}

export const PORCENTAJES_PREMIOS_DEFECTO: PorcentajesPremios = {
  primero: 50,
  segundo: 25,
  tercero: 12.5,
  cuarto: 7.5,
  quinto: 5,
}

export const GRUPOS_CONFIG_DEFECTO: Record<
  string,
  [string, string, string, string]
> = {
  A: ['', '', '', ''],
  B: ['', '', '', ''],
  C: ['', '', '', ''],
  D: ['', '', '', ''],
  E: ['', '', '', ''],
  F: ['', '', '', ''],
}

export const CONFIG_EUROCOPA_DEFECTO: ConfiguracionEurocopa = {
  nombreTorneo: 'UEFA EURO 2028',
  numGrupos: 6,
  seleccionesPorGrupo: 4,
  gruposConfig: GRUPOS_CONFIG_DEFECTO,
  selecciones: Array(24).fill(''),
  goleadores: Array(16).fill(''),
  porcentajesPremios: PORCENTAJES_PREMIOS_DEFECTO,
}

export function obtenerLetrasGrupos(numGrupos: number): string[] {
  return Array.from({ length: Math.max(1, numGrupos) }, (_, i) =>
    String.fromCharCode(65 + i)
  )
}

export function obtenerGruposConfig(
  config: ConfiguracionEurocopa
): Record<string, [string, string, string, string]> {
  const letras = obtenerLetrasGrupos(config.numGrupos)
  const resultado: Record<string, [string, string, string, string]> = {}
  for (let g = 0; g < letras.length; g++) {
    const letra = letras[g]
    const existente = config.gruposConfig?.[letra]
    if (existente && existente.length === 4) {
      resultado[letra] = [
        existente[0] ?? '',
        existente[1] ?? '',
        existente[2] ?? '',
        existente[3] ?? '',
      ]
    } else {
      const base = g * 4
      resultado[letra] = [
        config.selecciones?.[base] ?? '',
        config.selecciones?.[base + 1] ?? '',
        config.selecciones?.[base + 2] ?? '',
        config.selecciones?.[base + 3] ?? '',
      ]
    }
  }
  return resultado
}

export function obtenerSeleccionesGrupo(
  config: ConfiguracionEurocopa,
  letra: string
): string[] {
  const grupos = obtenerGruposConfig(config)
  return (grupos[letra] ?? []).map((s) => s.trim()).filter(Boolean)
}

export function obtenerSeleccionesPorConfig(
  config: ConfiguracionEurocopa
): string[] {
  const grupos = obtenerGruposConfig(config)
  const letras = obtenerLetrasGrupos(config.numGrupos)
  return letras.flatMap((letra) => grupos[letra] ?? ['', '', '', ''])
}

export function obtenerSeleccionesActivas(
  config: ConfiguracionEurocopa
): string[] {
  return obtenerSeleccionesPorConfig(config)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function obtenerGoleadoresPorConfig(
  config: ConfiguracionEurocopa
): string[] {
  const base = Array.isArray(config.goleadores) ? config.goleadores : []
  return Array.from({ length: 16 }, (_, i) => base[i] ?? '')
}

export function obtenerGoleadoresActivos(
  config: ConfiguracionEurocopa
): string[] {
  return obtenerGoleadoresPorConfig(config)
    .map((g) => g.trim())
    .filter(Boolean)
}

// Orden cronológico exacto según el Match Schedule oficial de la UEFA EURO 2028
const CALENDARIO_OFICIAL_EURO28: ReadonlyArray<{
  jornada: 1 | 2 | 3
  fecha: string
  grupo: string
  idxLocal: number
  idxVisitante: number
}> = [
  // JORNADA 1 (09/06 al 13/06)
  { jornada: 1, fecha: '09/06', grupo: 'A', idxLocal: 0, idxVisitante: 1 }, // A1 vs A2 (Cardiff)
  { jornada: 1, fecha: '10/06', grupo: 'B', idxLocal: 2, idxVisitante: 3 }, // B3 vs B4 (Dublin)
  { jornada: 1, fecha: '10/06', grupo: 'A', idxLocal: 2, idxVisitante: 3 }, // A3 vs A4 (Glasgow)
  { jornada: 1, fecha: '10/06', grupo: 'B', idxLocal: 0, idxVisitante: 1 }, // B1 vs B2 (Manchester)
  { jornada: 1, fecha: '11/06', grupo: 'D', idxLocal: 2, idxVisitante: 3 }, // D3 vs D4 (Liverpool)
  { jornada: 1, fecha: '11/06', grupo: 'C', idxLocal: 2, idxVisitante: 3 }, // C3 vs C4 (Birmingham)
  { jornada: 1, fecha: '11/06', grupo: 'D', idxLocal: 0, idxVisitante: 1 }, // D1 vs D2 (Tottenham)
  { jornada: 1, fecha: '11/06', grupo: 'C', idxLocal: 0, idxVisitante: 1 }, // C1 vs C2 (Wembley)
  { jornada: 1, fecha: '12/06', grupo: 'E', idxLocal: 0, idxVisitante: 1 }, // E1 vs E2 (Dublin)
  { jornada: 1, fecha: '12/06', grupo: 'E', idxLocal: 2, idxVisitante: 3 }, // E3 vs E4 (Newcastle)
  { jornada: 1, fecha: '13/06', grupo: 'F', idxLocal: 0, idxVisitante: 1 }, // F1 vs F2 (Glasgow)
  { jornada: 1, fecha: '13/06', grupo: 'F', idxLocal: 2, idxVisitante: 3 }, // F3 vs F4 (Manchester)

  // JORNADA 2 (14/06 al 17/06)
  { jornada: 2, fecha: '14/06', grupo: 'A', idxLocal: 0, idxVisitante: 2 }, // A1 vs A3 (Cardiff)
  { jornada: 2, fecha: '14/06', grupo: 'A', idxLocal: 1, idxVisitante: 3 }, // A2 vs A4 (Liverpool)
  { jornada: 2, fecha: '15/06', grupo: 'C', idxLocal: 1, idxVisitante: 3 }, // C2 vs C4 (Newcastle)
  { jornada: 2, fecha: '15/06', grupo: 'C', idxLocal: 0, idxVisitante: 2 }, // C1 vs C3 (Tottenham)
  { jornada: 2, fecha: '15/06', grupo: 'B', idxLocal: 0, idxVisitante: 2 }, // B1 vs B3 (Wembley)
  { jornada: 2, fecha: '16/06', grupo: 'E', idxLocal: 0, idxVisitante: 2 }, // E1 vs E3 (Dublin)
  { jornada: 2, fecha: '16/06', grupo: 'D', idxLocal: 1, idxVisitante: 3 }, // D2 vs D4 (Manchester)
  { jornada: 2, fecha: '16/06', grupo: 'B', idxLocal: 1, idxVisitante: 3 }, // B2 vs B4 (Birmingham)
  { jornada: 2, fecha: '16/06', grupo: 'D', idxLocal: 0, idxVisitante: 2 }, // D1 vs D3 (Wembley)
  { jornada: 2, fecha: '17/06', grupo: 'F', idxLocal: 0, idxVisitante: 2 }, // F1 vs F3 (Glasgow)
  { jornada: 2, fecha: '17/06', grupo: 'F', idxLocal: 1, idxVisitante: 3 }, // F2 vs F4 (Newcastle)
  { jornada: 2, fecha: '17/06', grupo: 'E', idxLocal: 1, idxVisitante: 3 }, // E2 vs E4 (Liverpool)

  // JORNADA 3 (18/06 al 21/06)
  { jornada: 3, fecha: '18/06', grupo: 'A', idxLocal: 3, idxVisitante: 0 }, // A4 vs A1 (Cardiff)
  { jornada: 3, fecha: '18/06', grupo: 'A', idxLocal: 1, idxVisitante: 2 }, // A2 vs A3 (Tottenham)
  { jornada: 3, fecha: '19/06', grupo: 'B', idxLocal: 1, idxVisitante: 2 }, // B2 vs B3 (Dublin)
  { jornada: 3, fecha: '19/06', grupo: 'B', idxLocal: 3, idxVisitante: 0 }, // B4 vs B1 (Wembley)
  { jornada: 3, fecha: '20/06', grupo: 'D', idxLocal: 1, idxVisitante: 2 }, // D2 vs D3 (Newcastle)
  { jornada: 3, fecha: '20/06', grupo: 'C', idxLocal: 3, idxVisitante: 0 }, // C4 vs C1 (Manchester)
  { jornada: 3, fecha: '20/06', grupo: 'C', idxLocal: 1, idxVisitante: 2 }, // C2 vs C3 (Liverpool)
  { jornada: 3, fecha: '20/06', grupo: 'D', idxLocal: 3, idxVisitante: 0 }, // D4 vs D1 (Birmingham)
  { jornada: 3, fecha: '21/06', grupo: 'F', idxLocal: 1, idxVisitante: 2 }, // F2 vs F3 (Cardiff)
  { jornada: 3, fecha: '21/06', grupo: 'E', idxLocal: 3, idxVisitante: 0 }, // E4 vs E1 (Dublin)
  { jornada: 3, fecha: '21/06', grupo: 'F', idxLocal: 3, idxVisitante: 0 }, // F4 vs F1 (Glasgow)
  { jornada: 3, fecha: '21/06', grupo: 'E', idxLocal: 1, idxVisitante: 2 }, // E2 vs E3 (Tottenham)
]

export function obtenerPartidosIniciales(
  config: ConfiguracionEurocopa
): PartidoPlantilla[] {
  const grupos = obtenerGruposConfig(config)
  return CALENDARIO_OFICIAL_EURO28.map((item, idx) => {
    const eqGrupo = grupos[item.grupo] ?? ['', '', '', '']
    const local =
      eqGrupo[item.idxLocal]?.trim() || `${item.grupo}${item.idxLocal + 1}`
    const visitante =
      eqGrupo[item.idxVisitante]?.trim() ||
      `${item.grupo}${item.idxVisitante + 1}`
    return {
      id: `p_${idx + 1}`,
      orden: idx + 1,
      jornada: item.jornada,
      fecha: item.fecha,
      hora: '',
      grupo: item.grupo,
      local,
      visitante,
    }
  })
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
  const letras = obtenerLetrasGrupos(config.numGrupos)
  const grupos: Record<string, string[]> = {}
  for (const l of letras) {
    grupos[l] = ['', '', '', '']
  }
  const selecciones = obtenerSeleccionesActivas(config)
  const golesSelecciones: Record<string, GolesEquipo> = {}
  for (const s of selecciones) {
    golesSelecciones[s] = { gf: '', gc: '' }
  }
  const goleadoresList = obtenerGoleadoresActivos(config)
  const goleadores: Record<string, number | ''> = {}
  for (const g of goleadoresList) {
    goleadores[g] = ''
  }

  return {
    partidos: {},
    grupos,
    eliminatorias: {
      octavos: Array(16).fill(''),
      cuartos: Array(8).fill(''),
      semifinales: Array(4).fill(''),
      tercero: '',
      cuarto: '',
      finalistas: ['', ''],
      subcampeon: '',
      campeon: '',
    },
    golesSelecciones,
    goleadores,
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
  const ficha = crearFichaVacia(config)
  return {
    grupos: ficha.grupos,
    eliminatorias: ficha.eliminatorias,
    golesSelecciones: ficha.golesSelecciones,
    goleadores: ficha.goleadores,
    extras: ficha.extras,
  }
}