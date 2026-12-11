import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabaseClient'
import {
  Trophy,
  ListOrdered,
  ClipboardList,
  ShieldCheck,
  Home,
  Lock,
  Unlock,
  KeyRound,
  LogOut,
  CheckCircle2,
  UserCheck,
  Flame,
  Award,
  Copy,
  Check,
  User,
  X,
  Menu,
  Calendar,
  Wallet,
  Save,
  ChevronRight,
  Users,
} from 'lucide-react'
import {
  PUNTOS_POR_DEFECTO,
  PORCENTAJES_PREMIOS_DEFECTO,
  CONFIG_EUROCOPA_DEFECTO,
  obtenerLetrasGrupos,
  obtenerGruposConfig,
  obtenerSeleccionesGrupo,
  obtenerGoleadoresPorConfig,
  obtenerSeleccionesActivas,
  obtenerGoleadoresActivos,
  obtenerPartidosIniciales,
  calcularSignoDesdeMarcador,
  crearFichaVacia,
  crearResultadosOficialesVacios,
  type ConfiguracionEurocopa,
  type FichaPronostico,
  type Participante,
  type PartidoPlantilla,
  type PorcentajesPremios,
  type PronosticoEliminatorias,
  type ResultadosOficiales,
  type Signo,
} from './data/mundialData'

type PantallaId =
  | 'inicio'
  | 'ficha'
  | 'publicos'
  | 'clasificacion'
  | 'admin-plantilla'
  | 'admin-calendario'
  | 'admin-resultados'
  | 'admin-participantes'
  | 'admin-pagos'
  | 'admin-premios'

type SubTabFicha =
  | 'partidos'
  | 'grupos'
  | 'eliminatorias'
  | 'equipos'
  | 'extras'

type TabResultadosAdmin =
  | 'partidos'
  | 'grupos'
  | 'eliminatorias'
  | 'equipos'
  | 'extras'

type VistaModalAcceso = 'login' | 'pedir' | 'estado' | 'recuperar'

interface EstadoGuardado {
  configTorneo: ConfiguracionEurocopa
  plazoCerrado: boolean
  participantes: Participante[]
  partidos: PartidoPlantilla[]
  resultadosOficiales: ResultadosOficiales
}

interface DesglosePuntuacion {
  partidos: number
  resultadosAcertados: number
  signosAcertados: number
  grupos: number
  eliminatorias: number
  golesEquipos: number
  goleadores: number
  extras: number
  bonusResultados: number
  bonusSignos: number
  total: number
}

const STORAGE_KEY = 'porra_eurocopa_v2'
const SOLICITUD_LOCAL_KEY = 'porra_eurocopa_solicitud_id'
const SESSION_STORAGE_KEY = 'porra_eurocopa_sesion'
const PIN_ADMIN_STORAGE_KEY = 'porra_eurocopa_pin_admin'
const REMOTE_STATE_ID = 'estado_principal'
const ADMIN_PIN_DEFAULT = '2026'

interface SesionGuardada {
  usuarioActivoId: string
  adminActivo: boolean
}

function cargarSesionGuardada(): SesionGuardada {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return { usuarioActivoId: '', adminActivo: false }
    const parsed = JSON.parse(raw) as Partial<SesionGuardada>
    return {
      usuarioActivoId:
        typeof parsed.usuarioActivoId === 'string'
          ? parsed.usuarioActivoId
          : '',
      adminActivo: parsed.adminActivo === true,
    }
  } catch {
    return { usuarioActivoId: '', adminActivo: false }
  }
}

function cargarPinAdminGuardado(): string {
  try {
    return window.localStorage.getItem(PIN_ADMIN_STORAGE_KEY) || ADMIN_PIN_DEFAULT
  } catch {
    return ADMIN_PIN_DEFAULT
  }
}

function generarCodigo6(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

function normTxt(v: string | undefined): string {
  return (v ?? '').trim().toLowerCase()
}

function formatearPct(valor: number): string {
  return `${String(valor).replace('.', ',')}%`
}

function opcionesSinDuplicados(
  pool: string[],
  seleccionados: string[],
  indexActual: number
): string[] {
  const actual = seleccionados[indexActual] ?? ''
  const ocupados = new Set(
    seleccionados
      .filter((val, idx) => idx !== indexActual && Boolean(val))
      .map((val) => normTxt(val))
  )
  return pool.filter(
    (item) => normTxt(item) === normTxt(actual) || !ocupados.has(normTxt(item))
  )
}

function normalizarFicha(
  ficha: Partial<FichaPronostico> | undefined,
  config: ConfiguracionEurocopa
): FichaPronostico {
  const base = crearFichaVacia(config)
  if (!ficha) return base
  return {
    partidos: { ...base.partidos, ...(ficha.partidos ?? {}) },
    grupos: { ...base.grupos, ...(ficha.grupos ?? {}) },
    eliminatorias: {
      ...base.eliminatorias,
      ...(ficha.eliminatorias ?? {}),
      octavos:
        ficha.eliminatorias?.octavos?.length === 16
          ? ficha.eliminatorias.octavos
          : base.eliminatorias.octavos,
      cuartos:
        ficha.eliminatorias?.cuartos?.length === 8
          ? ficha.eliminatorias.cuartos
          : base.eliminatorias.cuartos,
      semifinales:
        ficha.eliminatorias?.semifinales?.length === 4
          ? ficha.eliminatorias.semifinales
          : base.eliminatorias.semifinales,
      finalistas:
        ficha.eliminatorias?.finalistas?.length === 2
          ? ficha.eliminatorias.finalistas
          : base.eliminatorias.finalistas,
    },
    golesSelecciones: {
      ...base.golesSelecciones,
      ...(ficha.golesSelecciones ?? {}),
    },
    goleadores: { ...base.goleadores, ...(ficha.goleadores ?? {}) },
    extras: { ...base.extras, ...(ficha.extras ?? {}) },
  }
}

function normalizarResultadosOficiales(
  res: Partial<ResultadosOficiales> | undefined,
  config: ConfiguracionEurocopa
): ResultadosOficiales {
  const norm = normalizarFicha(res, config)
  return {
    grupos: norm.grupos,
    eliminatorias: norm.eliminatorias,
    golesSelecciones: norm.golesSelecciones,
    goleadores: norm.goleadores,
    extras: norm.extras,
  }
}

function normalizarEstadoGuardado(
  parsed: EstadoGuardado | null | undefined
): EstadoGuardado | null {
  if (!parsed) return null
  const baseConfig: ConfiguracionEurocopa = {
    ...CONFIG_EUROCOPA_DEFECTO,
    ...(parsed.configTorneo ?? {}),
    porcentajesPremios: {
      ...PORCENTAJES_PREMIOS_DEFECTO,
      ...(parsed.configTorneo?.porcentajesPremios ?? {}),
    },
  }
  const gruposConfig = obtenerGruposConfig(baseConfig)
  const config: ConfiguracionEurocopa = {
    ...baseConfig,
    gruposConfig,
    selecciones: obtenerLetrasGrupos(baseConfig.numGrupos).flatMap(
      (l) => gruposConfig[l] ?? ['', '', '', '']
    ),
  }
  return {
    configTorneo: config,
    plazoCerrado: Boolean(parsed.plazoCerrado),
    participantes: Array.isArray(parsed.participantes)
      ? parsed.participantes.map((p, i) => ({
          ...p,
          usuario:
            p.usuario ||
            p.nombre.toLowerCase().replace(/\s+/g, '') ||
            `user${i + 1}`,
          password: p.password ?? '',
          aprobado: typeof p.aprobado === 'boolean' ? p.aprobado : true,
          activado:
            typeof p.activado === 'boolean'
              ? p.activado
              : Boolean(p.aprobado && p.password),
          pagado: Boolean(p.pagado),
          codigoActivacion: p.codigoActivacion ?? '',
          codigoRecuperacion: p.codigoRecuperacion ?? '',
          pronostico: normalizarFicha(p.pronostico, config),
        }))
      : [],
    partidos:
      Array.isArray(parsed.partidos) && parsed.partidos.length === 36
        ? parsed.partidos
        : obtenerPartidosIniciales(config),
    resultadosOficiales: normalizarResultadosOficiales(
      parsed.resultadosOficiales,
      config
    ),
  }
}

function cargarEstadoGuardado(): EstadoGuardado | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as EstadoGuardado
    return normalizarEstadoGuardado(parsed)
  } catch {
    return null
  }
}

const PANTALLAS_PRINCIPALES: ReadonlyArray<{
  id: PantallaId
  titulo: string
  icono: typeof Home
}> = [
  { id: 'inicio', titulo: 'Inicio', icono: Home },
  { id: 'ficha', titulo: 'Mi Ficha', icono: ClipboardList },
  { id: 'publicos', titulo: 'Pronósticos', icono: UserCheck },
  { id: 'clasificacion', titulo: 'Clasificación', icono: ListOrdered },
]

const PANTALLAS_ADMIN: ReadonlyArray<{
  id: PantallaId
  titulo: string
  icono: typeof ShieldCheck
}> = [
  {
    id: 'admin-plantilla',
    titulo: 'Grupos y Goleadores',
    icono: ClipboardList,
  },
  { id: 'admin-calendario', titulo: 'Calendario', icono: Calendar },
  { id: 'admin-resultados', titulo: 'Resultados Oficiales', icono: Trophy },
  {
    id: 'admin-participantes',
    titulo: 'Participantes y Solicitudes',
    icono: Users,
  },
  { id: 'admin-pagos', titulo: 'Pagos', icono: Wallet },
  { id: 'admin-premios', titulo: 'Reparto de Premios', icono: Award },
]

export function App() {
  const estadoInicial = useMemo(() => cargarEstadoGuardado(), [])
  const sesionInicial = useMemo(() => cargarSesionGuardada(), [])

  const [pantalla, setPantalla] = useState<PantallaId>('inicio')
  const [subTabFicha, setSubTabFicha] = useState<SubTabFicha>('partidos')
  const [jornadaActiva, setJornadaActiva] = useState<1 | 2 | 3>(1)
  const [jornadaCalendario, setJornadaCalendario] = useState<1 | 2 | 3>(1)
  const [jornadaAdmin, setJornadaAdmin] = useState<1 | 2 | 3>(1)
  const [tabResultadosAdmin, setTabResultadosAdmin] =
    useState<TabResultadosAdmin>('partidos')

  const [adminActivo, setAdminActivo] = useState<boolean>(
    () => sesionInicial.adminActivo
  )
  const [pinModalAbierto, setPinModalAbierto] = useState<boolean>(false)
  const [pinAdminActual, setPinAdminActual] =
    useState<string>(() => cargarPinAdminGuardado())
  const [pinInput, setPinInput] = useState<string>('')
  const [pinError, setPinError] = useState<string>('')
  const [cambiandoPin, setCambiandoPin] = useState<boolean>(false)
  const [nuevoPin1, setNuevoPin1] = useState<string>('')
  const [nuevoPin2, setNuevoPin2] = useState<string>('')
  const [errorCambioPin, setErrorCambioPin] = useState<string>('')
  const [menuAbierto, setMenuAbierto] = useState<boolean>(false)

  const [configTorneo, setConfigTorneo] = useState<ConfiguracionEurocopa>(
    () => estadoInicial?.configTorneo ?? CONFIG_EUROCOPA_DEFECTO
  )
  const [borradorGrupos, setBorradorGrupos] = useState<
    Record<string, [string, string, string, string]>
  >(() =>
    obtenerGruposConfig(estadoInicial?.configTorneo ?? CONFIG_EUROCOPA_DEFECTO)
  )
  const [borradorGoleadores, setBorradorGoleadores] = useState<string[]>(() =>
    obtenerGoleadoresPorConfig(
      estadoInicial?.configTorneo ?? CONFIG_EUROCOPA_DEFECTO
    )
  )

  const [plazoCerrado, setPlazoCerrado] = useState<boolean>(
    () => estadoInicial?.plazoCerrado ?? false
  )
  const [participantes, setParticipantes] = useState<Participante[]>(
    () => estadoInicial?.participantes ?? []
  )
  const [partidos, setPartidos] = useState<PartidoPlantilla[]>(
    () =>
      estadoInicial?.partidos ??
      obtenerPartidosIniciales(
        estadoInicial?.configTorneo ?? CONFIG_EUROCOPA_DEFECTO
      )
  )
  const [resultadosOficiales, setResultadosOficiales] =
    useState<ResultadosOficiales>(
      () =>
        estadoInicial?.resultadosOficiales ??
        crearResultadosOficialesVacios(
          estadoInicial?.configTorneo ?? CONFIG_EUROCOPA_DEFECTO
        )
    )
  const [jugadorSeleccionadoId, setJugadorSeleccionadoId] = useState<string>(
    () =>
      estadoInicial?.participantes?.find((p) => p.aprobado && p.activado)?.id ??
      ''
  )
  const [fechaTablaDiaria, setFechaTablaDiaria] = useState<string>('')

  const [solicitudPendienteId, setSolicitudPendienteId] = useState<string>(
    () => window.localStorage.getItem(SOLICITUD_LOCAL_KEY) ?? ''
  )
  const [vistaModalAcceso, setVistaModalAcceso] = useState<VistaModalAcceso>(
    () =>
      window.localStorage.getItem(SOLICITUD_LOCAL_KEY) ? 'estado' : 'login'
  )
  const [nombreLogin, setNombreLogin] = useState<string>('')
  const [passwordLogin, setPasswordLogin] = useState<string>('')
  const [nombreSolicitud, setNombreSolicitud] = useState<string>('')
  const [codigoActivacionInput, setCodigoActivacionInput] =
    useState<string>('')
  const [passwordNueva, setPasswordNueva] = useState<string>('')
  const [passwordRepetida, setPasswordRepetida] = useState<string>('')
  const [nombreRecuperar, setNombreRecuperar] = useState<string>('')
  const [codigoRecuperarInput, setCodigoRecuperarInput] = useState<string>('')
  const [errorModalAcceso, setErrorModalAcceso] = useState<string>('')
  const [infoModalAcceso, setInfoModalAcceso] = useState<string>('')
  const [codigoCopiadoId, setCodigoCopiadoId] = useState<string>('')

  const [usuarioActivoId, setUsuarioActivoId] = useState<string>(
    () => sesionInicial.usuarioActivoId
  )
  const [fichaForm, setFichaForm] = useState<FichaPronostico>(() =>
    normalizarFicha(
      estadoInicial?.participantes.find(
        (participante) => participante.id === sesionInicial.usuarioActivoId
      )?.pronostico,
      estadoInicial?.configTorneo ?? CONFIG_EUROCOPA_DEFECTO
    )
  )
  const [mensajeForm, setMensajeForm] = useState<string>('')
  const [estadoSupabaseListo, setEstadoSupabaseListo] = useState(false)
  const [estadoInicialCargado, setEstadoInicialCargado] = useState(false)
  const [splashVisible, setSplashVisible] = useState(true)
  const [splashFadeOut, setSplashFadeOut] = useState(false)
  const [splashMinimoCumplido, setSplashMinimoCumplido] = useState(false)

  const participantesAprobados = useMemo(
    () => participantes.filter((p) => p.aprobado && p.activado),
    [participantes]
  )

  const fichasEnviadasCount = useMemo(
    () => participantesAprobados.filter((p) => p.enviado).length,
    [participantesAprobados]
  )

  const solicitudesPendientesCount = useMemo(
    () => participantes.filter((p) => !p.aprobado || !p.activado).length,
    [participantes]
  )

  const pagadosCount = useMemo(
    () => participantes.filter((p) => Boolean(p.pagado)).length,
    [participantes]
  )

  const usuarioActivo = useMemo(
    () => participantes.find((p) => p.id === usuarioActivoId) ?? null,
    [participantes, usuarioActivoId]
  )

  const usuarioNombre = adminActivo
    ? 'Administrador'
    : usuarioActivo?.nombre ?? ''

  const solicitudActual = useMemo(
    () =>
      participantes.find(
        (p) => p.id === solicitudPendienteId && !p.activado
      ) ?? null,
    [participantes, solicitudPendienteId]
  )

  const puedeEditarFicha = Boolean(
    !adminActivo &&
      !plazoCerrado &&
      usuarioActivo &&
      usuarioActivo.aprobado &&
      usuarioActivo.activado
  )

  const letrasGrupos = useMemo(
    () => obtenerLetrasGrupos(configTorneo.numGrupos),
    [configTorneo.numGrupos]
  )

  const seleccionesTorneo = useMemo(
    () => obtenerSeleccionesActivas(configTorneo),
    [configTorneo]
  )

  const goleadoresTorneo = useMemo(
    () => obtenerGoleadoresActivos(configTorneo),
    [configTorneo]
  )

  const porcentajesLista = useMemo(() => {
    const p = configTorneo.porcentajesPremios ?? PORCENTAJES_PREMIOS_DEFECTO
    return [
      { puesto: 1, etiqueta: '1º puesto', porcentaje: p.primero },
      { puesto: 2, etiqueta: '2º puesto', porcentaje: p.segundo },
      { puesto: 3, etiqueta: '3º puesto', porcentaje: p.tercero },
      { puesto: 4, etiqueta: '4º puesto', porcentaje: p.cuarto },
      { puesto: 5, etiqueta: '5º puesto', porcentaje: p.quinto },
    ]
  }, [configTorneo.porcentajesPremios])

  const sumaPorcentajes = useMemo(() => {
    return porcentajesLista.reduce((acc, item) => acc + item.porcentaje, 0)
  }, [porcentajesLista])

  const partidosPorJornada = useMemo(() => {
    const mapa: Record<1 | 2 | 3, PartidoPlantilla[]> = {
      1: [],
      2: [],
      3: [],
    }
    for (const p of partidos) {
      if (p.jornada === 1 || p.jornada === 2 || p.jornada === 3) {
        mapa[p.jornada].push(p)
      }
    }
    mapa[1].sort((a, b) => a.orden - b.orden)
    mapa[2].sort((a, b) => a.orden - b.orden)
    mapa[3].sort((a, b) => a.orden - b.orden)
    return mapa
  }, [partidos])

  const fechasDisponibles = useMemo(() => {
    const setFechas = new Set(partidos.map((p) => p.fecha).filter(Boolean))
    return Array.from(setFechas)
  }, [partidos])

  useEffect(() => {
    const timer = window.setTimeout(() => setSplashMinimoCumplido(true), 1600)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!splashMinimoCumplido || !estadoInicialCargado) return

    setSplashFadeOut(true)
    const timer = window.setTimeout(() => setSplashVisible(false), 500)
    return () => window.clearTimeout(timer)
  }, [estadoInicialCargado, splashMinimoCumplido])

  useEffect(() => {
    if (
      fechasDisponibles.length > 0 &&
      !fechasDisponibles.includes(fechaTablaDiaria)
    ) {
      setFechaTablaDiaria(fechasDisponibles[0])
    }
  }, [fechasDisponibles, fechaTablaDiaria])

  useEffect(() => {
    try {
      const payload: EstadoGuardado = {
        configTorneo,
        plazoCerrado,
        participantes,
        partidos,
        resultadosOficiales,
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignora fallos de almacenamiento local
    }
  }, [configTorneo, plazoCerrado, participantes, partidos, resultadosOficiales])

  useEffect(() => {
    try {
      const sesion: SesionGuardada = { usuarioActivoId, adminActivo }
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sesion))
    } catch (error) {
      console.error('No se pudo guardar la sesión en localStorage.', error)
    }
  }, [usuarioActivoId, adminActivo])

  useEffect(() => {
    const clienteSupabase = supabase
    if (!clienteSupabase) {
      setEstadoInicialCargado(true)
      return
    }

    let cancelado = false
    const cargarEstadoRemoto = async () => {
      const { data, error } = await clienteSupabase
        .from('porra_eurocopa_estado')
        .select('estado')
        .eq('id', REMOTE_STATE_ID)
        .maybeSingle()

      if (error) {
        console.error('No se pudo cargar el estado desde Supabase.', error)
        if (!cancelado) setEstadoInicialCargado(true)
        return
      }
      if (cancelado) return

      if (data?.estado) {
        try {
          const estadoSupabase = data.estado as EstadoGuardado & {
            pinAdminActual?: unknown
          }
          if (
            typeof estadoSupabase.pinAdminActual === 'string' &&
            estadoSupabase.pinAdminActual
          ) {
            setPinAdminActual(estadoSupabase.pinAdminActual)
            try {
              window.localStorage.setItem(
                PIN_ADMIN_STORAGE_KEY,
                estadoSupabase.pinAdminActual
              )
            } catch (error) {
              console.error('No se pudo guardar el PIN en localStorage.', error)
            }
          }
          const estadoRemoto = normalizarEstadoGuardado(
            estadoSupabase
          )
          if (!estadoRemoto) {
            console.error('El estado remoto de Supabase no tiene un formato válido.')
          } else {
            setConfigTorneo(estadoRemoto.configTorneo)
            setBorradorGrupos(obtenerGruposConfig(estadoRemoto.configTorneo))
            setBorradorGoleadores(
              obtenerGoleadoresPorConfig(estadoRemoto.configTorneo)
            )
            setPlazoCerrado(estadoRemoto.plazoCerrado)
            setParticipantes(estadoRemoto.participantes)
            setPartidos(estadoRemoto.partidos)
            setResultadosOficiales(estadoRemoto.resultadosOficiales)
            const participanteActivo = estadoRemoto.participantes.find(
              (participante) =>
                participante.id === sesionInicial.usuarioActivoId
            )
            if (participanteActivo) {
              setFichaForm(
                normalizarFicha(
                  participanteActivo.pronostico,
                  estadoRemoto.configTorneo
                )
              )
            }
          }
        } catch (error) {
          console.error('No se pudo interpretar el estado de Supabase.', error)
        }
      }
      setEstadoSupabaseListo(true)
      setEstadoInicialCargado(true)
    }

    void cargarEstadoRemoto()
    return () => {
      cancelado = true
    }
  }, [sesionInicial])

  useEffect(() => {
    const clienteSupabase = supabase
    if (!clienteSupabase || !estadoSupabaseListo) return

    const payload: EstadoGuardado & { pinAdminActual: string } = {
      configTorneo,
      plazoCerrado,
      participantes,
      partidos,
      resultadosOficiales,
      pinAdminActual,
    }
    const guardarEstadoRemoto = async () => {
      const { error } = await clienteSupabase
        .from('porra_eurocopa_estado')
        .upsert(
          { id: REMOTE_STATE_ID, estado: payload },
          { onConflict: 'id' }
        )

      if (error) {
        console.error('No se pudo guardar el estado en Supabase.', error)
      }
    }
    void guardarEstadoRemoto()
  }, [
    configTorneo,
    estadoSupabaseListo,
    participantes,
    partidos,
    plazoCerrado,
    pinAdminActual,
    resultadosOficiales,
  ])

  useEffect(() => {
    if (participantesAprobados.length > 0 && !jugadorSeleccionadoId) {
      setJugadorSeleccionadoId(participantesAprobados[0].id)
    }
  }, [participantesAprobados, jugadorSeleccionadoId])

  const irA = (destino: PantallaId) => {
    if (destino === 'ficha' && adminActivo && !usuarioActivo) {
      setPantalla('inicio')
      return
    }

    const esRutaAdmin = destino.startsWith('admin-')
    if (esRutaAdmin && !adminActivo) {
      setPinInput('')
      setPinError('')
      setPinModalAbierto(true)
      return
    }
    if (destino === 'admin-plantilla') {
      setBorradorGrupos(obtenerGruposConfig(configTorneo))
      setBorradorGoleadores(obtenerGoleadoresPorConfig(configTorneo))
    }
    setMensajeForm('')
    setPantalla(destino)
    setMenuAbierto(false)
    window.scrollTo({ top: 0 })
  }

  const comprobarPinAdmin = (e: React.FormEvent) => {
    e.preventDefault()
    if (pinInput.trim() === pinAdminActual) {
      setAdminActivo(true)
      setUsuarioActivoId('')
      setPinModalAbierto(false)
      setPinInput('')
      setPinError('')
      setMenuAbierto(false)
      setPantalla('inicio')
    } else {
      setPinError('PIN de administrador incorrecto.')
      setPinInput('')
    }
  }

  const salirDeAdminAModoJugador = () => {
    setMenuAbierto(false)
    setAdminActivo(false)
    setPinInput('')
    setPinError('')
    setPantalla('inicio')
    window.scrollTo({ top: 0 })
  }

  const cerrarSesionJugador = () => {
    setUsuarioActivoId('')
    setFichaForm(crearFichaVacia(configTorneo))
    setMensajeForm('')
    setErrorModalAcceso('')
    setInfoModalAcceso('')
    setVistaModalAcceso('login')
    setPantalla('inicio')
  }

  const guardarNuevoPinAdmin = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorCambioPin('')
    if (nuevoPin1.trim().length < 4) {
      setErrorCambioPin('El PIN debe tener al menos 4 números.')
      return
    }
    if (nuevoPin1 !== nuevoPin2) {
      setErrorCambioPin('Los dos PIN no coinciden.')
      return
    }
    const nuevoPin = nuevoPin1.trim()
    setPinAdminActual(nuevoPin)
    try {
      window.localStorage.setItem(PIN_ADMIN_STORAGE_KEY, nuevoPin)
    } catch (error) {
      console.error('No se pudo guardar el PIN en localStorage.', error)
    }
    setNuevoPin1('')
    setNuevoPin2('')
    setCambiandoPin(false)
    setMensajeForm('PIN de administrador actualizado correctamente.')
  }

  const copiarCodigo = async (id: string, codigo?: string) => {
    if (!codigo) return
    try {
      await navigator.clipboard.writeText(codigo)
      setCodigoCopiadoId(id)
      window.setTimeout(() => setCodigoCopiadoId(''), 2000)
    } catch {
      // Ignora si el navegador bloquea portapapeles
    }
  }

  const actualizarPorcentajeAdmin = (
    clave: keyof PorcentajesPremios,
    valorTexto: string
  ) => {
    const num = Math.max(0, Math.min(100, Number(valorTexto) || 0))
    setConfigTorneo((prev) => ({
      ...prev,
      porcentajesPremios: {
        ...prev.porcentajesPremios,
        [clave]: num,
      },
    }))
  }

  const guardarGruposYGoleadoresAdmin = () => {
    const gruposLimpios: Record<string, [string, string, string, string]> = {}
    for (const letra of letrasGrupos) {
      const eq = borradorGrupos[letra] ?? ['', '', '', '']
      gruposLimpios[letra] = [
        eq[0].trim(),
        eq[1].trim(),
        eq[2].trim(),
        eq[3].trim(),
      ]
    }
    const seleccionesPlanas = letrasGrupos.flatMap(
      (letra) => gruposLimpios[letra]
    )
    const goleadoresLimpios = borradorGoleadores.map((g) => g.trim())

    const nuevaConfig: ConfiguracionEurocopa = {
      ...configTorneo,
      gruposConfig: gruposLimpios,
      selecciones: seleccionesPlanas,
      goleadores: goleadoresLimpios,
    }

    setConfigTorneo(nuevaConfig)

    // Regenera los 36 partidos con los cruces oficiales de cada grupo (A1..A4..F4)
    const partidosReordenados = obtenerPartidosIniciales(nuevaConfig)
    setPartidos((prevPartidos) =>
      partidosReordenados.map((nuevo) => {
        const previo = prevPartidos.find((p) => p.id === nuevo.id)
        return {
          ...nuevo,
          hora: previo?.hora ?? '',
          golesLocal: previo?.golesLocal,
          golesVisitante: previo?.golesVisitante,
        }
      })
    )

    setFichaForm((prev) => normalizarFicha(prev, nuevaConfig))
    setParticipantes((prevParticipantes) =>
      prevParticipantes.map((p) => ({
        ...p,
        pronostico: normalizarFicha(p.pronostico, nuevaConfig),
      }))
    )

    const totalSel = seleccionesPlanas.filter(Boolean).length
    const totalGol = goleadoresLimpios.filter(Boolean).length
    setMensajeForm(
      `Guardado: ${totalSel} selecciones repartidas en sus grupos y ${totalGol} goleadores. Calendario oficial actualizado.`
    )
  }

  const actualizarDatosPartidoAdmin = (
    partidoId: string,
    campo: 'fecha' | 'hora' | 'grupo' | 'local' | 'visitante',
    valor: string
  ) => {
    setPartidos((prev) =>
      prev.map((p) => (p.id === partidoId ? { ...p, [campo]: valor } : p))
    )
  }

  const enviarSolicitudAcceso = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorModalAcceso('')
    const nombreLimpio = nombreSolicitud.trim()
    if (!nombreLimpio) {
      setErrorModalAcceso('Escribe tu nombre tal como te conocemos.')
      return
    }
    const yaExiste = participantes.find(
      (p) => normTxt(p.nombre) === normTxt(nombreLimpio)
    )
    if (yaExiste) {
      if (!yaExiste.activado) {
        setSolicitudPendienteId(yaExiste.id)
        window.localStorage.setItem(SOLICITUD_LOCAL_KEY, yaExiste.id)
        setVistaModalAcceso('estado')
        setInfoModalAcceso(
          'Ya tienes una solicitud creada. Introduce el código cuando te lo pase el administrador.'
        )
        return
      }
      setErrorModalAcceso(
        'Ese nombre ya está registrado y activo. Inicia sesión con tu contraseña.'
      )
      return
    }

    const nuevoId = `u_${Date.now()}`
    const nuevo: Participante = {
      id: nuevoId,
      nombre: nombreLimpio,
      usuario: nombreLimpio.toLowerCase(),
      password: '',
      aprobado: false,
      activado: false,
      pagado: false,
      codigoActivacion: '',
      codigoRecuperacion: '',
      enviado: false,
      pronostico: crearFichaVacia(configTorneo),
    }

    setParticipantes((prev) => [...prev, nuevo])
    setSolicitudPendienteId(nuevoId)
    window.localStorage.setItem(SOLICITUD_LOCAL_KEY, nuevoId)
    setNombreSolicitud('')
    setVistaModalAcceso('estado')
    setInfoModalAcceso(
      'Solicitud enviada. Cuando el administrador la acepte, introduce aquí el código de 6 dígitos.'
    )
  }

  const completarActivacionCuenta = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorModalAcceso('')
    if (!solicitudActual) {
      setErrorModalAcceso('No se ha encontrado ninguna solicitud pendiente.')
      return
    }
    if (!solicitudActual.aprobado || !solicitudActual.codigoActivacion) {
      setErrorModalAcceso(
        'El administrador aún no ha aceptado tu solicitud ni generado tu código.'
      )
      return
    }
    if (codigoActivacionInput.trim() !== solicitudActual.codigoActivacion) {
      setErrorModalAcceso('El código de activación no es correcto.')
      return
    }
    if (passwordNueva.trim().length < 4) {
      setErrorModalAcceso('La contraseña debe tener al menos 4 caracteres.')
      return
    }
    if (passwordNueva !== passwordRepetida) {
      setErrorModalAcceso('Las dos contraseñas no coinciden.')
      return
    }

    const fichaInicial = normalizarFicha(
      solicitudActual.pronostico,
      configTorneo
    )

    setParticipantes((prev) =>
      prev.map((p) =>
        p.id === solicitudActual.id
          ? {
              ...p,
              password: passwordNueva,
              activado: true,
              codigoActivacion: '',
            }
          : p
      )
    )
    window.localStorage.removeItem(SOLICITUD_LOCAL_KEY)
    setSolicitudPendienteId('')
    setAdminActivo(false)
    setUsuarioActivoId(solicitudActual.id)
    setFichaForm(fichaInicial)
    setMensajeForm(
      `¡Cuenta activada, ${solicitudActual.nombre}! Ya puedes rellenar tu ficha.`
    )
    setPantalla('ficha')
  }

  const iniciarSesionJugador = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorModalAcceso('')
    const nombreNorm = normTxt(nombreLogin)
    if (!nombreNorm || !passwordLogin) {
      setErrorModalAcceso('Introduce tu nombre y tu contraseña.')
      return
    }
    const encontrado = participantes.find(
      (p) =>
        normTxt(p.nombre) === nombreNorm || normTxt(p.usuario) === nombreNorm
    )
    if (!encontrado) {
      setErrorModalAcceso(
        'No existe ningún participante con ese nombre. Pulsa "Pedir acceso" si aún no te has unido.'
      )
      return
    }
    if (!encontrado.activado) {
      setSolicitudPendienteId(encontrado.id)
      window.localStorage.setItem(SOLICITUD_LOCAL_KEY, encontrado.id)
      setVistaModalAcceso('estado')
      setInfoModalAcceso(
        'Tu cuenta está pendiente de activación. Introduce el código del administrador y crea tu contraseña.'
      )
      return
    }
    if (encontrado.password !== passwordLogin) {
      setErrorModalAcceso('Contraseña incorrecta.')
      return
    }

    setAdminActivo(false)
    setUsuarioActivoId(encontrado.id)
    setFichaForm(normalizarFicha(encontrado.pronostico, configTorneo))
    setNombreLogin('')
    setPasswordLogin('')
    setMensajeForm('')
    setPantalla('inicio')
  }

  const cambiarPasswordConCodigo = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorModalAcceso('')
    const encontrado = participantes.find(
      (p) => normTxt(p.nombre) === normTxt(nombreRecuperar)
    )
    if (!encontrado || !encontrado.activado) {
      setErrorModalAcceso('No se encontró una cuenta activa con ese nombre.')
      return
    }
    if (!encontrado.codigoRecuperacion) {
      setErrorModalAcceso(
        'Pide primero al administrador que genere tu código de recuperación.'
      )
      return
    }
    if (codigoRecuperarInput.trim() !== encontrado.codigoRecuperacion) {
      setErrorModalAcceso('El código de recuperación no es correcto.')
      return
    }
    if (passwordNueva.trim().length < 4) {
      setErrorModalAcceso('La nueva contraseña debe tener al menos 4 caracteres.')
      return
    }
    if (passwordNueva !== passwordRepetida) {
      setErrorModalAcceso('Las dos contraseñas no coinciden.')
      return
    }

    setParticipantes((prev) =>
      prev.map((p) =>
        p.id === encontrado.id
          ? {
              ...p,
              password: passwordNueva,
              codigoRecuperacion: '',
            }
          : p
      )
    )
    setAdminActivo(false)
    setUsuarioActivoId(encontrado.id)
    setFichaForm(normalizarFicha(encontrado.pronostico, configTorneo))
    setPantalla('inicio')
  }

  const aceptarSolicitudAdmin = (id: string) => {
    const codigo = generarCodigo6()
    setParticipantes((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              aprobado: true,
              codigoActivacion: p.codigoActivacion || codigo,
            }
          : p
      )
    )
  }

  const generarCodigoRecuperacionAdmin = (id: string) => {
    const codigo = generarCodigo6()
    setParticipantes((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, codigoRecuperacion: codigo } : p
      )
    )
  }

  const eliminarParticipanteAdmin = (id: string) => {
    const participante = participantes.find((p) => p.id === id)
    const nombreParticipante = participante ? ` (${participante.nombre})` : ''
    const confirmado = window.confirm(
      `Vas a eliminar esta cuenta, ¿estás seguro?${nombreParticipante}`
    )
    if (!confirmado) return

    setParticipantes((prev) => prev.filter((p) => p.id !== id))
    if (usuarioActivoId === id) {
      setUsuarioActivoId('')
      setPantalla('inicio')
    }
    if (solicitudPendienteId === id) {
      setSolicitudPendienteId('')
      window.localStorage.removeItem(SOLICITUD_LOCAL_KEY)
    }
  }

  const alternarEstadoPago = (id: string) => {
    setParticipantes((prev) =>
      prev.map((p) => (p.id === id ? { ...p, pagado: !p.pagado } : p))
    )
  }

  const actualizarPronosticoPartidoForm = (
    partidoId: string,
    lado: 'local' | 'visitante',
    valorTexto: string
  ) => {
    const limpio: number | '' =
      valorTexto === '' ? '' : Math.max(0, Number(valorTexto))
    setFichaForm((prev) => {
      const actual = prev.partidos[partidoId] ?? {
        golesLocal: '',
        golesVisitante: '',
        signo: '',
      }
      const nuevoLocal = lado === 'local' ? limpio : actual.golesLocal
      const nuevoVisitante =
        lado === 'visitante' ? limpio : actual.golesVisitante
      const signoCalculado = calcularSignoDesdeMarcador(
        nuevoLocal,
        nuevoVisitante
      )
      return {
        ...prev,
        partidos: {
          ...prev.partidos,
          [partidoId]: {
            golesLocal: nuevoLocal,
            golesVisitante: nuevoVisitante,
            signo: actual.signo === '' ? signoCalculado : actual.signo,
          },
        },
      }
    })
  }

  const actualizarSignoPartidoForm = (partidoId: string, nuevoSigno: Signo) => {
    setFichaForm((prev) => {
      const actual = prev.partidos[partidoId] ?? {
        golesLocal: '',
        golesVisitante: '',
        signo: '',
      }
      return {
        ...prev,
        partidos: {
          ...prev.partidos,
          [partidoId]: {
            ...actual,
            signo: nuevoSigno,
          },
        },
      }
    })
  }

  const actualizarPosicionGrupo = (
    letra: string,
    posIndex: number,
    seleccion: string
  ) => {
    setFichaForm((prev) => {
      const actual = prev.grupos[letra] ?? ['', '', '', '']
      const copia = [...actual]
      copia[posIndex] = seleccion
      return {
        ...prev,
        grupos: {
          ...prev.grupos,
          [letra]: copia,
        },
      }
    })
  }

  const actualizarListaEliminatoria = (
    ronda: keyof Pick<
      PronosticoEliminatorias,
      'octavos' | 'cuartos' | 'semifinales'
    >,
    index: number,
    valor: string
  ) => {
    setFichaForm((prev) => {
      const copia = [...prev.eliminatorias[ronda]]
      copia[index] = valor
      return {
        ...prev,
        eliminatorias: {
          ...prev.eliminatorias,
          [ronda]: copia,
        },
      }
    })
  }

  const actualizarGolesSeleccionForm = (
    seleccion: string,
    campo: 'gf' | 'gc',
    valorTexto: string
  ) => {
    const limpio: number | '' =
      valorTexto === '' ? '' : Math.max(0, Number(valorTexto))
    setFichaForm((prev) => {
      const actual = prev.golesSelecciones[seleccion] ?? { gf: '', gc: '' }
      return {
        ...prev,
        golesSelecciones: {
          ...prev.golesSelecciones,
          [seleccion]: {
            ...actual,
            [campo]: limpio,
          },
        },
      }
    })
  }

  const actualizarGolesJugadorForm = (jugador: string, valorTexto: string) => {
    const limpio: number | '' =
      valorTexto === '' ? '' : Math.max(0, Number(valorTexto))
    setFichaForm((prev) => ({
      ...prev,
      goleadores: {
        ...prev.goleadores,
        [jugador]: limpio,
      },
    }))
  }

  const guardarPronosticoCompleto = () => {
    if (!puedeEditarFicha || !usuarioActivo) return
    setParticipantes((prev) =>
      prev.map((p) =>
        p.id === usuarioActivo.id
          ? { ...p, enviado: true, pronostico: fichaForm }
          : p
      )
    )
    setMensajeForm(
      `Ficha guardada para ${usuarioActivo.nombre}. Permanecerá oculta hasta que el administrador cierre el plazo.`
    )
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const actualizarResultadoPartido = (
    partidoId: string,
    lado: 'local' | 'visitante',
    valorTexto: string
  ) => {
    const limpio =
      valorTexto === '' ? undefined : Math.max(0, Number(valorTexto))
    setPartidos((prev) =>
      prev.map((p) => {
        if (p.id !== partidoId) return p
        if (lado === 'local') {
          return { ...p, golesLocal: limpio }
        }
        return { ...p, golesVisitante: limpio }
      })
    )
  }

  const actualizarGrupoOficial = (
    letra: string,
    posIndex: number,
    seleccion: string
  ) => {
    setResultadosOficiales((prev) => {
      const actual = prev.grupos[letra] ?? ['', '', '', '']
      const copia = [...actual]
      copia[posIndex] = seleccion
      return {
        ...prev,
        grupos: {
          ...prev.grupos,
          [letra]: copia,
        },
      }
    })
  }

  const actualizarListaEliminatoriaOficial = (
    ronda: keyof Pick<
      PronosticoEliminatorias,
      'octavos' | 'cuartos' | 'semifinales'
    >,
    index: number,
    valor: string
  ) => {
    setResultadosOficiales((prev) => {
      const copia = [...prev.eliminatorias[ronda]]
      copia[index] = valor
      return {
        ...prev,
        eliminatorias: {
          ...prev.eliminatorias,
          [ronda]: copia,
        },
      }
    })
  }

  const actualizarGolesSeleccionOficial = (
    seleccion: string,
    campo: 'gf' | 'gc',
    valorTexto: string
  ) => {
    const limpio: number | '' =
      valorTexto === '' ? '' : Math.max(0, Number(valorTexto))
    setResultadosOficiales((prev) => {
      const actual = prev.golesSelecciones[seleccion] ?? { gf: '', gc: '' }
      return {
        ...prev,
        golesSelecciones: {
          ...prev.golesSelecciones,
          [seleccion]: {
            ...actual,
            [campo]: limpio,
          },
        },
      }
    })
  }

  const actualizarGolesJugadorOficial = (
    jugador: string,
    valorTexto: string
  ) => {
    const limpio: number | '' =
      valorTexto === '' ? '' : Math.max(0, Number(valorTexto))
    setResultadosOficiales((prev) => ({
      ...prev,
      goleadores: {
        ...prev.goleadores,
        [jugador]: limpio,
      },
    }))
  }

  const calcularDesgloseBase = (
    p: Participante
  ): Omit<
    DesglosePuntuacion,
    'bonusResultados' | 'bonusSignos' | 'total'
  > => {
    let puntosPartidos = 0
    let resultadosAcertados = 0
    let signosAcertados = 0

    for (const partido of partidos) {
      if (
        partido.golesLocal === undefined ||
        partido.golesVisitante === undefined
      ) {
        continue
      }
      const pron = p.pronostico.partidos[partido.id]
      if (!pron) continue

      const signoReal = calcularSignoDesdeMarcador(
        partido.golesLocal,
        partido.golesVisitante
      )
      const signoPron: Signo =
        pron.signo ||
        calcularSignoDesdeMarcador(pron.golesLocal, pron.golesVisitante)

      const exacto =
        pron.golesLocal !== '' &&
        pron.golesVisitante !== '' &&
        Number(pron.golesLocal) === partido.golesLocal &&
        Number(pron.golesVisitante) === partido.golesVisitante

      if (exacto) {
        puntosPartidos += PUNTOS_POR_DEFECTO.partidoExacto
        resultadosAcertados += 1
      }

      if (signoReal && signoPron === signoReal) {
        puntosPartidos += PUNTOS_POR_DEFECTO.partidoSigno
        signosAcertados += 1
      }
    }

    let puntosGrupos = 0
    for (const letra of letrasGrupos) {
      const real = resultadosOficiales.grupos[letra] ?? []
      const pron = p.pronostico.grupos[letra] ?? []
      let aciertosGrupo = 0
      for (let i = 0; i < 4; i++) {
        if (real[i] && pron[i] && normTxt(real[i]) === normTxt(pron[i])) {
          aciertosGrupo += 1
        }
      }
      if (aciertosGrupo === 4) {
        puntosGrupos += PUNTOS_POR_DEFECTO.grupo4Aciertos
      } else if (aciertosGrupo >= 2) {
        puntosGrupos += PUNTOS_POR_DEFECTO.grupo2Aciertos
      } else if (aciertosGrupo === 1) {
        puntosGrupos += PUNTOS_POR_DEFECTO.grupo1Acierto
      }
    }

    let puntosEliminatorias = 0
    const contarCoincidenciasRonda = (
      reales: string[],
      pronosticados: string[],
      ptsPorAcierto: number
    ) => {
      const setReales = new Set(reales.map(normTxt).filter(Boolean))
      if (setReales.size === 0) return 0
      const usados = new Set<string>()
      let pts = 0
      for (const item of pronosticados) {
        const key = normTxt(item)
        if (key && setReales.has(key) && !usados.has(key)) {
          usados.add(key)
          pts += ptsPorAcierto
        }
      }
      return pts
    }

    puntosEliminatorias += contarCoincidenciasRonda(
      resultadosOficiales.eliminatorias.octavos,
      p.pronostico.eliminatorias.octavos,
      PUNTOS_POR_DEFECTO.octavos
    )
    puntosEliminatorias += contarCoincidenciasRonda(
      resultadosOficiales.eliminatorias.cuartos,
      p.pronostico.eliminatorias.cuartos,
      PUNTOS_POR_DEFECTO.cuartos
    )
    puntosEliminatorias += contarCoincidenciasRonda(
      resultadosOficiales.eliminatorias.semifinales,
      p.pronostico.eliminatorias.semifinales,
      PUNTOS_POR_DEFECTO.semifinales
    )
    puntosEliminatorias += contarCoincidenciasRonda(
      resultadosOficiales.eliminatorias.finalistas,
      p.pronostico.eliminatorias.finalistas,
      PUNTOS_POR_DEFECTO.final
    )

    if (
      resultadosOficiales.eliminatorias.tercero &&
      normTxt(resultadosOficiales.eliminatorias.tercero) ===
        normTxt(p.pronostico.eliminatorias.tercero)
    ) {
      puntosEliminatorias += PUNTOS_POR_DEFECTO.terceroCuarto
    }
    if (
      resultadosOficiales.eliminatorias.cuarto &&
      normTxt(resultadosOficiales.eliminatorias.cuarto) ===
        normTxt(p.pronostico.eliminatorias.cuarto)
    ) {
      puntosEliminatorias += PUNTOS_POR_DEFECTO.terceroCuarto
    }
    if (
      resultadosOficiales.eliminatorias.subcampeon &&
      normTxt(resultadosOficiales.eliminatorias.subcampeon) ===
        normTxt(p.pronostico.eliminatorias.subcampeon)
    ) {
      puntosEliminatorias += PUNTOS_POR_DEFECTO.subcampeon
    }
    if (
      resultadosOficiales.eliminatorias.campeon &&
      normTxt(resultadosOficiales.eliminatorias.campeon) ===
        normTxt(p.pronostico.eliminatorias.campeon)
    ) {
      puntosEliminatorias += PUNTOS_POR_DEFECTO.campeon
    }

    let puntosGolesEquipos = 0
    for (const sel of seleccionesTorneo) {
      const real = resultadosOficiales.golesSelecciones[sel]
      const pron = p.pronostico.golesSelecciones[sel]
      if (!real || !pron) continue
      if (real.gf !== '' && pron.gf !== '' && Number(real.gf) === Number(pron.gf)) {
        puntosGolesEquipos += PUNTOS_POR_DEFECTO.golesEquipo
      }
      if (real.gc !== '' && pron.gc !== '' && Number(real.gc) === Number(pron.gc)) {
        puntosGolesEquipos += PUNTOS_POR_DEFECTO.golesEquipo
      }
    }

    let puntosGoleadores = 0
    for (const jug of goleadoresTorneo) {
      const real = resultadosOficiales.goleadores[jug]
      const pron = p.pronostico.goleadores[jug]
      if (
        real !== undefined &&
        real !== '' &&
        pron !== undefined &&
        pron !== '' &&
        Number(real) === Number(pron)
      ) {
        puntosGoleadores += PUNTOS_POR_DEFECTO.goleador
      }
    }

    let puntosExtras = 0
    const camposExtraEquipo = [
      'masGoleada',
      'menosGoleada',
      'masGoleadora',
      'menosGoleadora',
    ] as const
    for (const campo of camposExtraEquipo) {
      const real = normTxt(resultadosOficiales.extras[campo])
      const pron = normTxt(p.pronostico.extras[campo])
      if (real && pron && real === pron) {
        puntosExtras += PUNTOS_POR_DEFECTO.extrasEquipo
      }
    }

    const camposPremios = ['balonOro', 'botaOro', 'guanteOro'] as const
    for (const campo of camposPremios) {
      const real = normTxt(resultadosOficiales.extras[campo])
      const pron = normTxt(p.pronostico.extras[campo])
      if (real && pron && real === pron) {
        puntosExtras += PUNTOS_POR_DEFECTO.premioIndividual
      }
    }

    return {
      partidos: puntosPartidos,
      resultadosAcertados,
      signosAcertados,
      grupos: puntosGrupos,
      eliminatorias: puntosEliminatorias,
      golesEquipos: puntosGolesEquipos,
      goleadores: puntosGoleadores,
      extras: puntosExtras,
    }
  }

  const rankingOrdenado = useMemo(() => {
    const baseList = participantesAprobados.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      base: calcularDesgloseBase(p),
    }))

    const maxResultados = baseList.reduce(
      (max, item) => Math.max(max, item.base.resultadosAcertados),
      0
    )
    const maxSignos = baseList.reduce(
      (max, item) => Math.max(max, item.base.signosAcertados),
      0
    )

    return baseList
      .map((item) => {
        const bonusResultados =
          maxResultados > 0 && item.base.resultadosAcertados === maxResultados
            ? PUNTOS_POR_DEFECTO.bonusMasResultados
            : 0
        const bonusSignos =
          maxSignos > 0 && item.base.signosAcertados === maxSignos
            ? PUNTOS_POR_DEFECTO.bonusMasSignos
            : 0
        const total =
          item.base.partidos +
          item.base.grupos +
          item.base.eliminatorias +
          item.base.golesEquipos +
          item.base.goleadores +
          item.base.extras +
          bonusResultados +
          bonusSignos

        const desglose: DesglosePuntuacion = {
          ...item.base,
          bonusResultados,
          bonusSignos,
          total,
        }

        return {
          id: item.id,
          nombre: item.nombre,
          desglose,
          puntos: total,
        }
      })
      .sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre))
  }, [
    participantesAprobados,
    partidos,
    resultadosOficiales,
    letrasGrupos,
    seleccionesTorneo,
    goleadoresTorneo,
  ])

  const jugadorActivo = useMemo(() => {
    return (
      participantesAprobados.find((p) => p.id === jugadorSeleccionadoId) ??
      participantesAprobados[0] ??
      null
    )
  }, [participantesAprobados, jugadorSeleccionadoId])

  const partidosDelDia = useMemo(() => {
    return partidos.filter((p) => p.fecha === fechaTablaDiaria)
  }, [partidos, fechaTablaDiaria])

  const todasLasPantallas = [...PANTALLAS_PRINCIPALES, ...PANTALLAS_ADMIN]
  const actual =
    todasLasPantallas.find((p) => p.id === pantalla) ?? PANTALLAS_PRINCIPALES[0]

  // Sin sesión iniciada (ni jugador ni admin), el modal de entrada es obligatorio (no hay modo mirar)
  const mostrarGateInicial = !usuarioNombre
  const mostrarMiFicha = !adminActivo || Boolean(usuarioActivo)

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 antialiased pt-[env(safe-area-inset-top)]">
      {splashVisible && (
        <div
          className={`splash-overlay${splashFadeOut ? ' is-fading' : ''}`}
          role="status"
          aria-live="polite"
        >
          <div className="splash-content">
            <img
              src="/euro-logo.png"
              alt="UEFA Euro 2028"
              className="splash-logo"
            />
            <h1 className="splash-title">PORRA UEFA EURO 2028</h1>
            <p className="splash-subtitle">Cargando datos oficiales...</p>
            <div
              className="splash-progress-track"
              role="progressbar"
              aria-label="Cargando datos oficiales"
            >
              <div className="splash-progress-bar" />
            </div>
          </div>
        </div>
      )}

      {/* Cabecera */}
      <header className="sticky top-0 z-10 bg-zinc-950/90 px-4 pb-3 pt-4 backdrop-blur-md border-b border-zinc-900">
        <div className="mx-auto flex w-full max-w-md md:max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-xl font-bold text-white truncate">
              {actual.titulo}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {usuarioNombre && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 border border-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-300">
                <User className="h-3.5 w-3.5 text-orange-400" />
                <span className="max-w-[95px] truncate">{usuarioNombre}</span>
              </span>
            )}

            {usuarioActivo && !adminActivo && (
              <button
                type="button"
                onClick={cerrarSesionJugador}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}

            {adminActivo && (
              <>
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2.5 py-1 text-xs font-semibold text-orange-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin
                </span>

                <button
                  type="button"
                  onClick={() => setMenuAbierto((prev) => !prev)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 transition-colors cursor-pointer"
                  aria-label="Menú de Administración"
                >
                  {menuAbierto ? (
                    <X className="h-5 w-5" />
                  ) : (
                    <Menu className="h-5 w-5" />
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Menú desplegable exclusivo de Administración */}
      {adminActivo && menuAbierto && (
        <div
          className="fixed inset-x-0 top-[65px] z-30 bg-zinc-950/95 border-b border-zinc-800 p-4 backdrop-blur-xl"
          style={{ top: 'calc(65px + env(safe-area-inset-top))' }}
        >
          <div className="mx-auto max-w-md space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 px-2 pb-2">
              Panel de Administración
            </p>
            {PANTALLAS_ADMIN.map((p) => {
              const activo = pantalla === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => irA(p.id)}
                  className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all cursor-pointer ${
                    activo
                      ? 'bg-orange-500/15 text-orange-400 border border-orange-500/30'
                      : 'text-zinc-300 hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <p.icono className="h-4 w-4 text-orange-400" />
                    <span>{p.titulo}</span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-zinc-500" />
                </button>
              )
            })}

            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-zinc-800 pt-3">
              <button
                type="button"
                onClick={() => {
                  setMenuAbierto(false)
                  setCambiandoPin(true)
                }}
                className="flex items-center justify-center gap-2 rounded-xl bg-zinc-900 p-3 text-xs font-semibold text-zinc-300 transition-all hover:bg-zinc-800 cursor-pointer"
              >
                <KeyRound className="h-4 w-4 text-orange-400" />
                Cambiar PIN
              </button>
              <button
                type="button"
                onClick={salirDeAdminAModoJugador}
                className="flex items-center justify-center gap-2 rounded-xl bg-zinc-900 p-3 text-xs font-semibold text-zinc-300 transition-all hover:bg-zinc-800 cursor-pointer"
              >
                <User className="h-4 w-4 text-orange-400" />
                Modo Jugador
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-md md:max-w-5xl px-4 pb-28 pt-4 space-y-4">
        {mensajeForm && (
          <div className="p-3.5 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-200 flex items-center gap-2 text-xs sm:text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-orange-400" />
            <span>{mensajeForm}</span>
          </div>
        )}

        {/* PANTALLA: INICIO */}
        {pantalla === 'inicio' && (
          <div className="space-y-4">
            <section className="rounded-2xl p-5 bg-zinc-900/80 border border-zinc-800 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30 truncate">
                  <img
                    src="/euro-logo.png"
                    alt=""
                    aria-hidden="true"
                    className="h-10 w-10 shrink-0 object-contain"
                  />
                  <span className="truncate">{configTorneo.nombreTorneo}</span>
                </span>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
                    plazoCerrado
                      ? 'bg-zinc-950 text-zinc-300 border-zinc-800'
                      : 'bg-sky-400/10 text-sky-400 border-sky-400/20'
                  }`}
                >
                  {plazoCerrado ? 'Plazo cerrado' : 'Plazo abierto'}
                </span>
              </div>

              <div>
                <h2 className="text-xl font-extrabold text-white">
                  {adminActivo
                    ? 'Panel de Administración activo'
                    : usuarioActivo
                      ? `Hola, ${usuarioActivo.nombre}`
                      : 'Bienvenido a la Porra'}
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  {adminActivo
                    ? 'Usa el menú superior (☰) para configurar los grupos, calendario oficial, resultados, participantes o pagos.'
                    : 'Rellena tu ficha completa antes del cierre del plazo y sigue la clasificación en vivo.'}
                </p>
              </div>

              {adminActivo ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPlazoCerrado((prev) => {
                        const nuevo = !prev
                        setMensajeForm(
                          nuevo
                            ? 'Plazo cerrado: ya nadie puede editar fichas y todos pueden ver los pronósticos.'
                            : 'Plazo abierto: los participantes vuelven a poder editar sus fichas.'
                        )
                        return nuevo
                      })
                    }
                    className="py-3 px-3 rounded-xl text-xs font-bold bg-zinc-950 border border-zinc-800 text-zinc-200 hover:bg-zinc-800 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {plazoCerrado ? (
                      <>
                        <Unlock className="w-4 h-4 text-emerald-400" />
                        <span>Reabrir plazo</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-amber-400" />
                        <span>Cerrar plazo</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={salirDeAdminAModoJugador}
                    className="py-3 px-3 rounded-xl text-xs font-bold bg-orange-600 hover:bg-blue-700 text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <User className="w-4 h-4" />
                    <span>Salir a Modo Jugador</span>
                  </button>
                  {usuarioActivo && (
                    <button
                      type="button"
                      onClick={() => irA('ficha')}
                      className="col-span-2 w-full py-3 px-4 rounded-xl text-xs font-extrabold uppercase tracking-wide bg-orange-600 hover:bg-blue-700 text-white transition cursor-pointer flex items-center justify-center gap-2"
                    >
                      <ClipboardList className="w-4 h-4" />
                      <span>Rellenar Mi Ficha</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => irA('ficha')}
                    className="w-full py-3 px-4 rounded-xl text-xs font-extrabold uppercase tracking-wide bg-orange-600 hover:bg-blue-700 text-white transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <ClipboardList className="w-4 h-4" />
                    <span>Rellenar Mi Ficha</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => irA('clasificacion')}
                    className="w-full py-3 px-4 rounded-xl text-xs font-extrabold uppercase tracking-wide bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <ListOrdered className="w-4 h-4 text-orange-400" />
                    <span>Ver Clasificación</span>
                  </button>
                </div>
              )}
            </section>

            <section className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl p-4 bg-zinc-900/80 border border-zinc-800 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Participantes
                </p>
                <p className="text-2xl font-extrabold text-white">
                  {participantesAprobados.length}
                </p>
                <p className="text-xs text-orange-400 font-medium">
                  {solicitudesPendientesCount} pendientes
                </p>
              </div>

              <div className="rounded-2xl p-4 bg-zinc-900/80 border border-zinc-800 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Fichas guardadas
                </p>
                <p className="text-2xl font-extrabold text-white">
                  {fichasEnviadasCount}{' '}
                  <span className="text-sm font-semibold text-zinc-500">
                    / {participantesAprobados.length}
                  </span>
                </p>
              </div>
            </section>

            <section className="rounded-2xl p-4 bg-zinc-900/80 border border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-orange-400">
                  Reparto de premios (5 primeros)
                </p>
                <span className="text-[11px] text-zinc-400">
                  Total: {formatearPct(sumaPorcentajes)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                {porcentajesLista.map((item) => (
                  <div
                    key={item.puesto}
                    className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between"
                  >
                    <span className="text-zinc-300">{item.etiqueta}</span>
                    <span className="font-extrabold text-orange-400">
                      {formatearPct(item.porcentaje)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* PANTALLA: MI FICHA */}
        {pantalla === 'ficha' && (
          <div className="space-y-4">
            <div className="rounded-2xl p-3 bg-zinc-900/80 border border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-300">
                  {puedeEditarFicha
                    ? `Editando ficha de ${usuarioActivo?.nombre}`
                    : plazoCerrado
                      ? 'Plazo cerrado (solo lectura)'
                      : adminActivo
                        ? 'Estás en Modo Admin (sal a Modo Jugador para apostar)'
                        : 'Inicia sesión como jugador para rellenar'}
                </span>
                {puedeEditarFicha && (
                  <button
                    type="button"
                    onClick={guardarPronosticoCompleto}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-blue-700 text-white flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Guardar Ficha</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['partidos', 'Partidos'],
                    ['grupos', 'Grupos'],
                    ['eliminatorias', 'Eliminatorias'],
                    ['equipos', 'GF / GC'],
                    ['extras', 'Goleadores y Extras'],
                  ] as const
                ).map(([id, etiqueta]) => {
                  const activa = subTabFicha === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSubTabFicha(id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                        activa
                          ? 'bg-orange-600 border-orange-500 text-white'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      {etiqueta}
                    </button>
                  )
                })}
              </div>
            </div>

            {subTabFicha === 'partidos' && (
              <section className="rounded-2xl p-4 bg-zinc-900/80 border border-zinc-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold">
                      Partidos y Signos — Jornada {jornadaActiva}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Exacto: +{PUNTOS_POR_DEFECTO.partidoExacto} pts · Signo: +
                      {PUNTOS_POR_DEFECTO.partidoSigno} pts
                    </p>
                  </div>

                  <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                    {([1, 2, 3] as const).map((j) => (
                      <button
                        key={j}
                        type="button"
                        onClick={() => setJornadaActiva(j)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          jornadaActiva === j
                            ? 'bg-orange-600 text-white'
                            : 'text-zinc-300'
                        }`}
                      >
                        J{j} ({partidosPorJornada[j].length})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  {partidosPorJornada[jornadaActiva].map((partido) => {
                    const pron = fichaForm.partidos[partido.id]
                    return (
                      <div
                        key={partido.id}
                        className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-400 truncate">
                            #{partido.orden} · {partido.fecha}
                            {partido.hora ? ` · ${partido.hora}` : ''} · G.
                            {partido.grupo}
                          </p>
                          <p className="font-bold text-xs sm:text-sm truncate mt-0.5">
                            {partido.local || 'Local'} vs{' '}
                            {partido.visitante || 'Visitante'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min={0}
                            disabled={!puedeEditarFicha}
                            value={pron?.golesLocal ?? ''}
                            onChange={(e) =>
                              actualizarPronosticoPartidoForm(
                                partido.id,
                                'local',
                                e.target.value
                              )
                            }
                            className="w-10 px-1 py-1 rounded border text-center font-bold bg-zinc-900 border-zinc-700 disabled:opacity-50"
                          />
                          <span className="text-zinc-500">-</span>
                          <input
                            type="number"
                            min={0}
                            disabled={!puedeEditarFicha}
                            value={pron?.golesVisitante ?? ''}
                            onChange={(e) =>
                              actualizarPronosticoPartidoForm(
                                partido.id,
                                'visitante',
                                e.target.value
                              )
                            }
                            className="w-10 px-1 py-1 rounded border text-center font-bold bg-zinc-900 border-zinc-700 disabled:opacity-50"
                          />
                          <select
                            disabled={!puedeEditarFicha}
                            value={pron?.signo ?? ''}
                            onChange={(e) =>
                              actualizarSignoPartidoForm(
                                partido.id,
                                e.target.value as Signo
                              )
                            }
                            className="w-11 px-1 py-1 rounded border text-center font-extrabold text-orange-400 bg-zinc-900 border-zinc-700 disabled:opacity-50"
                          >
                            <option value="">—</option>
                            <option value="1">1</option>
                            <option value="X">X</option>
                            <option value="2">2</option>
                          </select>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {/* GRUPOS: cada grupo filtra sus propias 4 selecciones y elimina las ya elegidas */}
            {subTabFicha === 'grupos' && (
              <section className="rounded-2xl p-4 bg-zinc-900/80 border border-zinc-800 space-y-4">
                <div>
                  <h2 className="text-base font-bold">
                    Clasificación de Grupos (1º a 4º)
                  </h2>
                  <p className="text-xs text-zinc-400">
                    1 acierto: {PUNTOS_POR_DEFECTO.grupo1Acierto} pts · 2
                    aciertos: {PUNTOS_POR_DEFECTO.grupo2Aciertos} pts · 4
                    aciertos: {PUNTOS_POR_DEFECTO.grupo4Aciertos} pts.
                  </p>
                </div>

                {seleccionesTorneo.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    El administrador aún no ha guardado los grupos.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    {letrasGrupos.map((letra) => {
                      const orden = fichaForm.grupos[letra] ?? ['', '', '', '']
                      const seleccionesDelGrupo = obtenerSeleccionesGrupo(
                        configTorneo,
                        letra
                      )
                      return (
                        <div
                          key={letra}
                          className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2"
                        >
                          <p className="font-bold text-sm text-orange-400">
                            Grupo {letra}
                          </p>
                          {[0, 1, 2, 3].map((pos) => {
                            const disponibles = opcionesSinDuplicados(
                              seleccionesDelGrupo,
                              orden,
                              pos
                            )
                            return (
                              <div key={pos} className="flex items-center gap-2">
                                <span className="w-5 font-semibold text-zinc-400">
                                  {pos + 1}º
                                </span>
                                <select
                                  disabled={!puedeEditarFicha}
                                  value={orden[pos] ?? ''}
                                  onChange={(e) =>
                                    actualizarPosicionGrupo(
                                      letra,
                                      pos,
                                      e.target.value
                                    )
                                  }
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
                                >
                                  <option value="">— Seleccionar —</option>
                                  {disponibles.map((sel) => (
                                    <option key={sel} value={sel}>
                                      {sel}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

            {/* ELIMINATORIAS: cada casilla oculta las selecciones ya elegidas en esa ronda */}
            {/* ELIMINATORIAS: casillas libres con todas las selecciones disponibles */}
{subTabFicha === 'eliminatorias' && (
  <section className="rounded-2xl p-4 bg-zinc-900/80 border border-zinc-800 space-y-4">
    <div className="flex items-center gap-2">
      <Flame className="w-5 h-5 text-orange-400" />
      <h2 className="text-base font-bold">
        Pronósticos de Eliminatorias
      </h2>
    </div>

    {seleccionesTorneo.length === 0 ? (
      <p className="text-xs text-zinc-400">
        El administrador aún no ha guardado las selecciones.
      </p>
    ) : (
      <>
        <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2 text-xs">
          <h3 className="font-bold text-orange-400">
            Octavos (16 plazas · {PUNTOS_POR_DEFECTO.octavos} pts x acierto)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {fichaForm.eliminatorias.octavos.map((val, idx) => {
              const disponibles = opcionesSinDuplicados(
                seleccionesTorneo,
                fichaForm.eliminatorias.octavos,
                idx
              )
              return (
                <select
                  key={`8vos_${idx}`}
                  disabled={!puedeEditarFicha}
                  value={val}
                  onChange={(e) =>
                    actualizarListaEliminatoria('octavos', idx, e.target.value)
                  }
                  className="px-2 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
                >
                  <option value="">Octavos {idx + 1}...</option>
                  {disponibles.map((sel) => (
                    <option key={sel} value={sel}>
                      {sel}
                    </option>
                  ))}
                </select>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
            <h3 className="font-bold text-orange-400">
              Cuartos (8 plazas · {PUNTOS_POR_DEFECTO.cuartos} pts)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {fichaForm.eliminatorias.cuartos.map((val, idx) => {
                const disponibles = opcionesSinDuplicados(
                  seleccionesTorneo,
                  fichaForm.eliminatorias.cuartos,
                  idx
                )
                return (
                  <select
                    key={`4tos_${idx}`}
                    disabled={!puedeEditarFicha}
                    value={val}
                    onChange={(e) =>
                      actualizarListaEliminatoria('cuartos', idx, e.target.value)
                    }
                    className="px-2 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
                  >
                    <option value="">Cuartos {idx + 1}...</option>
                    {disponibles.map((sel) => (
                      <option key={sel} value={sel}>
                        {sel}
                      </option>
                    ))}
                  </select>
                )
              })}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
            <h3 className="font-bold text-orange-400">
              Semifinales (4 plazas · {PUNTOS_POR_DEFECTO.semifinales} pts)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {fichaForm.eliminatorias.semifinales.map((val, idx) => {
                const disponibles = opcionesSinDuplicados(
                  seleccionesTorneo,
                  fichaForm.eliminatorias.semifinales,
                  idx
                )
                return (
                  <select
                    key={`semi_${idx}`}
                    disabled={!puedeEditarFicha}
                    value={val}
                    onChange={(e) =>
                      actualizarListaEliminatoria(
                        'semifinales',
                        idx,
                        e.target.value
                      )
                    }
                    className="px-2 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
                  >
                    <option value="">Semifinal {idx + 1}...</option>
                    {disponibles.map((sel) => (
                      <option key={sel} value={sel}>
                        {sel}
                      </option>
                    ))}
                  </select>
                )
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
            <label className="font-semibold text-zinc-300">
              3º Puesto ({PUNTOS_POR_DEFECTO.terceroCuarto} pts)
            </label>
            <select
              disabled={!puedeEditarFicha}
              value={fichaForm.eliminatorias.tercero}
              onChange={(e) =>
                setFichaForm((prev) => ({
                  ...prev,
                  eliminatorias: {
                    ...prev.eliminatorias,
                    tercero: e.target.value,
                  },
                }))
              }
              className="w-full px-2 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
            >
              <option value="">Selecciona...</option>
              {opcionesSinDuplicados(
                seleccionesTorneo,
                [
                  fichaForm.eliminatorias.tercero,
                  fichaForm.eliminatorias.cuarto,
                ],
                0
              ).map((sel) => (
                <option key={sel} value={sel}>
                  {sel}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
            <label className="font-semibold text-zinc-300">
              4º Puesto ({PUNTOS_POR_DEFECTO.terceroCuarto} pts)
            </label>
            <select
              disabled={!puedeEditarFicha}
              value={fichaForm.eliminatorias.cuarto}
              onChange={(e) =>
                setFichaForm((prev) => ({
                  ...prev,
                  eliminatorias: {
                    ...prev.eliminatorias,
                    cuarto: e.target.value,
                  },
                }))
              }
              className="w-full px-2 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
            >
              <option value="">Selecciona...</option>
              {opcionesSinDuplicados(
                seleccionesTorneo,
                [
                  fichaForm.eliminatorias.tercero,
                  fichaForm.eliminatorias.cuarto,
                ],
                1
              ).map((sel) => (
                <option key={sel} value={sel}>
                  {sel}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
            <label className="font-semibold text-zinc-300">
              Finalista 1 ({PUNTOS_POR_DEFECTO.final} pts)
            </label>
            <select
              disabled={!puedeEditarFicha}
              value={fichaForm.eliminatorias.finalistas[0]}
              onChange={(e) =>
                setFichaForm((prev) => ({
                  ...prev,
                  eliminatorias: {
                    ...prev.eliminatorias,
                    finalistas: [
                      e.target.value,
                      prev.eliminatorias.finalistas[1],
                    ],
                  },
                }))
              }
              className="w-full px-2 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
            >
              <option value="">Selecciona...</option>
              {opcionesSinDuplicados(
                seleccionesTorneo,
                fichaForm.eliminatorias.finalistas,
                0
              ).map((sel) => (
                <option key={sel} value={sel}>
                  {sel}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
            <label className="font-semibold text-zinc-300">
              Finalista 2 ({PUNTOS_POR_DEFECTO.final} pts)
            </label>
            <select
              disabled={!puedeEditarFicha}
              value={fichaForm.eliminatorias.finalistas[1]}
              onChange={(e) =>
                setFichaForm((prev) => ({
                  ...prev,
                  eliminatorias: {
                    ...prev.eliminatorias,
                    finalistas: [
                      prev.eliminatorias.finalistas[0],
                      e.target.value,
                    ],
                  },
                }))
              }
              className="w-full px-2 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
            >
              <option value="">Selecciona...</option>
              {opcionesSinDuplicados(
                seleccionesTorneo,
                fichaForm.eliminatorias.finalistas,
                1
              ).map((sel) => (
                <option key={sel} value={sel}>
                  {sel}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-orange-500/40 space-y-1">
            <label className="font-bold text-orange-400">
              CAMPEÓN (+{PUNTOS_POR_DEFECTO.campeon} pts)
            </label>
            <select
              disabled={!puedeEditarFicha}
              value={fichaForm.eliminatorias.campeon}
              onChange={(e) =>
                setFichaForm((prev) => ({
                  ...prev,
                  eliminatorias: {
                    ...prev.eliminatorias,
                    campeon: e.target.value,
                  },
                }))
              }
              className="w-full px-3 py-2 rounded-xl border text-sm bg-zinc-900 border-zinc-700 disabled:opacity-50"
            >
              <option value="">Selecciona campeón...</option>
              {opcionesSinDuplicados(
                seleccionesTorneo,
                [
                  fichaForm.eliminatorias.campeon,
                  fichaForm.eliminatorias.subcampeon,
                ],
                0
              ).map((sel) => (
                <option key={sel} value={sel}>
                  {sel}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
            <label className="font-bold text-zinc-200">
              SUBCAMPEÓN (+{PUNTOS_POR_DEFECTO.subcampeon} pts)
            </label>
            <select
              disabled={!puedeEditarFicha}
              value={fichaForm.eliminatorias.subcampeon}
              onChange={(e) =>
                setFichaForm((prev) => ({
                  ...prev,
                  eliminatorias: {
                    ...prev.eliminatorias,
                    subcampeon: e.target.value,
                  },
                }))
              }
              className="w-full px-3 py-2 rounded-xl border text-sm bg-zinc-900 border-zinc-700 disabled:opacity-50"
            >
              <option value="">Selecciona subcampeón...</option>
              {opcionesSinDuplicados(
                seleccionesTorneo,
                [
                  fichaForm.eliminatorias.campeon,
                  fichaForm.eliminatorias.subcampeon,
                ],
                1
              ).map((sel) => (
                <option key={sel} value={sel}>
                  {sel}
                </option>
              ))}
            </select>
          </div>
        </div>
      </>
    )}
  </section>
)}

            {subTabFicha === 'equipos' && (
              <section className="rounded-2xl p-4 bg-zinc-900/80 border border-zinc-800 space-y-4">
                <div>
                  <h2 className="text-base font-bold">
                    Goles de Selecciones (GF y GC)
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {PUNTOS_POR_DEFECTO.golesEquipo} pts por acierto en GF / GC.
                  </p>
                </div>

                {seleccionesTorneo.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    El administrador aún no ha guardado las selecciones.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                    {seleccionesTorneo.map((sel) => {
                      const g = fichaForm.golesSelecciones[sel] ?? {
                        gf: '',
                        gc: '',
                      }
                      return (
                        <div
                          key={sel}
                          className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <span className="font-semibold truncate">{sel}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] text-zinc-400">GF</span>
                            <input
                              type="number"
                              min={0}
                              disabled={!puedeEditarFicha}
                              value={g.gf}
                              onChange={(e) =>
                                actualizarGolesSeleccionForm(
                                  sel,
                                  'gf',
                                  e.target.value
                                )
                              }
                              className="w-12 px-1.5 py-1 rounded border text-center bg-zinc-900 border-zinc-700 disabled:opacity-50"
                            />
                            <span className="text-[11px] text-zinc-400">GC</span>
                            <input
                              type="number"
                              min={0}
                              disabled={!puedeEditarFicha}
                              value={g.gc}
                              onChange={(e) =>
                                actualizarGolesSeleccionForm(
                                  sel,
                                  'gc',
                                  e.target.value
                                )
                              }
                              className="w-12 px-1.5 py-1 rounded border text-center bg-zinc-900 border-zinc-700 disabled:opacity-50"
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

            {subTabFicha === 'extras' && (
              <section className="rounded-2xl p-4 bg-zinc-900/80 border border-zinc-800 space-y-4">
                <h2 className="text-base font-bold">Goleadores y Extras</h2>

                <div className="space-y-2 text-xs">
                  <h3 className="font-bold text-orange-400">
                    Goleadores ({PUNTOS_POR_DEFECTO.goleador} pts x acierto)
                  </h3>
                  {goleadoresTorneo.length === 0 ? (
                    <p className="text-zinc-400">
                      El administrador aún no ha guardado los goleadores.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {goleadoresTorneo.map((jug) => (
                        <div
                          key={jug}
                          className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <span className="font-medium truncate">{jug}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="number"
                              min={0}
                              disabled={!puedeEditarFicha}
                              value={fichaForm.goleadores[jug] ?? ''}
                              onChange={(e) =>
                                actualizarGolesJugadorForm(jug, e.target.value)
                              }
                              className="w-12 px-1.5 py-1 rounded border text-center bg-zinc-900 border-zinc-700 disabled:opacity-50"
                            />
                            <span className="text-[11px] text-zinc-400">
                              goles
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  <h3 className="font-bold text-orange-400">
                    Extras de Selección (8 pts) y Premios Individuales (15 pts)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {(
                      [
                        ['masGoleada', 'Más goleada (8 pts)'],
                        ['menosGoleada', 'Menos goleada (8 pts)'],
                        ['masGoleadora', 'Más goleadora (8 pts)'],
                        ['menosGoleadora', 'Menos goleadora (8 pts)'],
                      ] as const
                    ).map(([campo, etiqueta]) => (
                      <div
                        key={campo}
                        className="p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                      >
                        <label className="block font-semibold mb-1 text-zinc-300">
                          {etiqueta}
                        </label>
                        <select
                          disabled={!puedeEditarFicha}
                          value={fichaForm.extras[campo]}
                          onChange={(e) =>
                            setFichaForm((prev) => ({
                              ...prev,
                              extras: {
                                ...prev.extras,
                                [campo]: e.target.value,
                              },
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
                        >
                          <option value="">— Seleccionar —</option>
                          {seleccionesTorneo.map((sel) => (
                            <option key={sel} value={sel}>
                              {sel}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    {(
                      [
                        ['balonOro', 'Balón de Oro (15 pts)'],
                        ['botaOro', 'Bota de Oro (15 pts)'],
                        ['guanteOro', 'Guante de Oro (15 pts)'],
                      ] as const
                    ).map(([campo, etiqueta]) => (
                      <div
                        key={campo}
                        className="p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                      >
                        <label className="block font-semibold mb-1 text-zinc-300">
                          {etiqueta}
                        </label>
                        <input
                          type="text"
                          disabled={!puedeEditarFicha}
                          value={fichaForm.extras[campo]}
                          onChange={(e) =>
                            setFichaForm((prev) => ({
                              ...prev,
                              extras: {
                                ...prev.extras,
                                [campo]: e.target.value,
                              },
                            }))
                          }
                          placeholder="Nombre del jugador..."
                          className="w-full px-2.5 py-1.5 rounded-lg border bg-zinc-900 border-zinc-700 disabled:opacity-50"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {puedeEditarFicha && (
              <button
                type="button"
                onClick={guardarPronosticoCompleto}
                className="w-full py-3.5 rounded-xl text-xs font-extrabold uppercase tracking-wide bg-orange-600 hover:bg-blue-700 text-white transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Guardar Mi Ficha Completa</span>
              </button>
            )}
          </div>
        )}

        {/* PANTALLA: PRONÓSTICOS DE TODOS */}
        {pantalla === 'publicos' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-zinc-900/80 border border-zinc-800 space-y-5">
            <div>
              <h2 className="text-lg font-bold">Pronósticos de Todos</h2>
              <p className="text-xs text-zinc-400">
                {plazoCerrado
                  ? 'Plazo cerrado: ya puedes revisar la ficha enviada por cada participante y la tabla diaria.'
                  : 'Mientras el plazo está abierto, las fichas de los demás permanecen ocultas.'}
              </p>
            </div>

            {!plazoCerrado ? (
              <div className="rounded-xl p-4 bg-zinc-950 border border-zinc-800 space-y-3">
                <div className="flex items-center gap-2 font-semibold text-sm text-orange-400">
                  <Lock className="w-4 h-4" />
                  <span>Ocultos hasta el cierre del plazo</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {participantesAprobados.map((p) => (
                    <span
                      key={p.id}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 border border-zinc-800"
                    >
                      {p.nombre} · {p.enviado ? 'Enviada' : 'Pendiente'}
                    </span>
                  ))}
                </div>
              </div>
            ) : participantesAprobados.length === 0 ? (
              <p className="text-sm text-zinc-400">
                No hay participantes activos todavía.
              </p>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="text-xs font-semibold text-zinc-300">
                    Ver ficha de:
                  </label>
                  <select
                    value={jugadorActivo?.id ?? ''}
                    onChange={(e) => setJugadorSeleccionadoId(e.target.value)}
                    className="px-3 py-2 rounded-xl border text-sm font-medium bg-zinc-950 border-zinc-800"
                  >
                    {participantesAprobados.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                {jugadorActivo && (
                  <div className="space-y-4">
                    <div className="rounded-xl p-4 bg-zinc-950 border border-zinc-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <p className="text-zinc-400">Campeón</p>
                        <p className="font-bold text-sm text-orange-400 mt-0.5">
                          {jugadorActivo.pronostico.eliminatorias.campeon || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-400">Subcampeón</p>
                        <p className="font-bold text-sm mt-0.5">
                          {jugadorActivo.pronostico.eliminatorias.subcampeon ||
                            '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-400">3º / 4º Puesto</p>
                        <p className="font-semibold mt-0.5">
                          {jugadorActivo.pronostico.eliminatorias.tercero || '—'}{' '}
                          /{' '}
                          {jugadorActivo.pronostico.eliminatorias.cuarto || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-400">Balón / Bota / Guante</p>
                        <p className="font-semibold mt-0.5">
                          {jugadorActivo.pronostico.extras.balonOro || '—'} ·{' '}
                          {jugadorActivo.pronostico.extras.botaOro || '—'} ·{' '}
                          {jugadorActivo.pronostico.extras.guanteOro || '—'}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl p-4 bg-zinc-950 border border-zinc-800 space-y-3">
                      <h3 className="font-bold text-sm text-orange-400">
                        Partidos de {jugadorActivo.nombre}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                        {partidos.map((partido) => {
                          const pron =
                            jugadorActivo.pronostico.partidos[partido.id]
                          const marcadorTxt =
                            pron &&
                            pron.golesLocal !== '' &&
                            pron.golesVisitante !== ''
                              ? `${pron.golesLocal}-${pron.golesVisitante}`
                              : '—'
                          const signoTxt =
                            pron?.signo ||
                            calcularSignoDesdeMarcador(
                              pron?.golesLocal ?? '',
                              pron?.golesVisitante ?? ''
                            ) ||
                            '—'
                          return (
                            <div
                              key={partido.id}
                              className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-[10px] text-zinc-400">
                                  J{partido.jornada} · {partido.fecha} · G.
                                  {partido.grupo}
                                </p>
                                <p className="font-semibold truncate">
                                  {partido.local} - {partido.visitante}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-bold">{marcadorTxt}</p>
                                <p className="font-semibold text-orange-400">
                                  {signoTxt}
                                </p>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {fechasDisponibles.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-300">
                        Tabla diaria comparativa:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {fechasDisponibles.map((fecha) => (
                          <button
                            key={fecha}
                            type="button"
                            onClick={() => setFechaTablaDiaria(fecha)}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                              fecha === fechaTablaDiaria
                                ? 'bg-orange-600 border-orange-500 text-white'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                            }`}
                          >
                            {fecha}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-zinc-800">
                      <table className="w-full text-xs text-center border-collapse">
                        <thead className="bg-zinc-950">
                          <tr>
                            <th
                              rowSpan={2}
                              className="py-2.5 px-3 text-left sticky left-0 z-10 bg-zinc-950 border-r border-zinc-800"
                            >
                              Jugador
                            </th>
                            {partidosDelDia.map((partido) => (
                              <th
                                key={partido.id}
                                colSpan={2}
                                className="py-2 px-2 border-r border-zinc-800 font-semibold"
                              >
                                {partido.local} - {partido.visitante}
                              </th>
                            ))}
                          </tr>
                          <tr className="border-t border-zinc-800">
                            {partidosDelDia.map((partido) => (
                              <th
                                key={`${partido.id}-sub`}
                                colSpan={2}
                                className="py-1.5 px-2 border-r border-zinc-800 text-[11px] font-medium text-zinc-400"
                              >
                                <div className="grid grid-cols-2 gap-2">
                                  <span>MARC</span>
                                  <span>SIG</span>
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {participantesAprobados.map((p) => (
                            <tr key={p.id} className="border-t border-zinc-800">
                              <td className="py-2.5 px-3 text-left font-semibold sticky left-0 z-10 bg-zinc-900 border-r border-zinc-800 whitespace-nowrap">
                                {p.nombre}
                              </td>
                              {partidosDelDia.map((partido) => {
                                const pron = p.pronostico.partidos[partido.id]
                                const marcador =
                                  pron &&
                                  pron.golesLocal !== '' &&
                                  pron.golesVisitante !== ''
                                    ? `${pron.golesLocal}-${pron.golesVisitante}`
                                    : '—'
                                const signo =
                                  pron?.signo ||
                                  calcularSignoDesdeMarcador(
                                    pron?.golesLocal ?? '',
                                    pron?.golesVisitante ?? ''
                                  ) ||
                                  '—'
                                return (
                                  <td
                                    key={`${p.id}-${partido.id}`}
                                    colSpan={2}
                                    className="py-2.5 px-2 border-r border-zinc-800 whitespace-nowrap"
                                  >
                                    <div className="grid grid-cols-2 gap-2 font-semibold">
                                      <span>{marcador}</span>
                                      <span className="text-orange-400">
                                        {signo}
                                      </span>
                                    </div>
                                  </td>
                                )
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* PANTALLA: CLASIFICACIÓN */}
        {pantalla === 'clasificacion' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-zinc-900/80 border border-zinc-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">Clasificación General</h2>
                <p className="text-xs text-zinc-400">
                  Bonus: +{PUNTOS_POR_DEFECTO.bonusMasResultados} pts más
                  exactos · +{PUNTOS_POR_DEFECTO.bonusMasSignos} pts más signos.
                </p>
              </div>
              <span className="text-xs text-zinc-400">
                {rankingOrdenado.length} participantes
              </span>
            </div>

            {rankingOrdenado.length === 0 ? (
              <p className="text-sm text-zinc-400">
                Todavía no hay participantes activos en la clasificación.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-zinc-800">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-zinc-950 text-zinc-300">
                    <tr>
                      <th className="py-3 px-3">Pos.</th>
                      <th className="py-3 px-3">Jugador</th>
                      <th className="py-3 px-2 text-right">Part.</th>
                      <th className="py-3 px-2 text-right">Grup.</th>
                      <th className="py-3 px-2 text-right">Elim.</th>
                      <th className="py-3 px-2 text-right">GF/GC</th>
                      <th className="py-3 px-2 text-right">Gol.</th>
                      <th className="py-3 px-2 text-right">Ext.</th>
                      <th className="py-3 px-2 text-right">Bonus</th>
                      <th className="py-3 px-3 text-right">Total</th>
                      <th className="py-3 px-3 text-right">Premio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankingOrdenado.map((fila, index) => {
                      const d = fila.desglose
                      const bonusTotal = d.bonusResultados + d.bonusSignos
                      const premioPuesto = porcentajesLista[index]
                      return (
                        <tr key={fila.id} className="border-t border-zinc-800">
                          <td className="py-3 px-3 font-bold">#{index + 1}</td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {plazoCerrado ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setJugadorSeleccionadoId(fila.id)
                                  irA('publicos')
                                }}
                                className="font-semibold text-orange-400 hover:underline cursor-pointer text-left"
                              >
                                {fila.nombre}
                              </button>
                            ) : (
                              <span className="font-medium">{fila.nombre}</span>
                            )}
                          </td>
                          <td className="py-3 px-2 text-right text-zinc-300">
                            {d.partidos}
                          </td>
                          <td className="py-3 px-2 text-right text-zinc-300">
                            {d.grupos}
                          </td>
                          <td className="py-3 px-2 text-right text-zinc-300">
                            {d.eliminatorias}
                          </td>
                          <td className="py-3 px-2 text-right text-zinc-300">
                            {d.golesEquipos}
                          </td>
                          <td className="py-3 px-2 text-right text-zinc-300">
                            {d.goleadores}
                          </td>
                          <td className="py-3 px-2 text-right text-zinc-300">
                            {d.extras}
                          </td>
                          <td className="py-3 px-2 text-right text-amber-300 font-semibold">
                            {bonusTotal > 0 ? `+${bonusTotal}` : '0'}
                          </td>
                          <td className="py-3 px-3 text-right font-extrabold text-orange-400">
                            {fila.puntos}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-emerald-400 whitespace-nowrap">
                            {premioPuesto
                              ? formatearPct(premioPuesto.porcentaje)
                              : '—'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ADMIN: GRUPOS (A1..F4) Y GOLEADORES */}
        {adminActivo && pantalla === 'admin-plantilla' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-zinc-900/80 border border-zinc-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-orange-400">
                  Grupos del Sorteo y Goleadores
                </h2>
                <p className="text-xs text-zinc-400">
                  Coloca cada selección en su posición oficial (A1..A4, B1..B4,
                  etc.). Al guardar, el calendario de las 3 jornadas se ordena
                  automáticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={guardarGruposYGoleadoresAdmin}
                className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-orange-600 hover:bg-blue-700 text-white cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>Guardar Grupos y Actualizar Calendario</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {letrasGrupos.map((letra) => {
                const eqGrupo = borradorGrupos[letra] ?? ['', '', '', '']
                return (
                  <div
                    key={`admin_grupo_${letra}`}
                    className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2"
                  >
                    <p className="font-bold text-sm text-orange-400">
                      Grupo {letra}
                    </p>
                    {[0, 1, 2, 3].map((pos) => (
                      <div
                        key={`admin_${letra}_${pos}`}
                        className="flex items-center gap-2"
                      >
                        <span className="w-7 text-[11px] font-bold text-zinc-400 shrink-0">
                          {letra}
                          {pos + 1}
                        </span>
                        <input
                          type="text"
                          value={eqGrupo[pos]}
                          onChange={(e) => {
                            const val = e.target.value
                            setBorradorGrupos((prev) => {
                              const actual = prev[letra] ?? ['', '', '', '']
                              const copia: [string, string, string, string] = [
                                actual[0],
                                actual[1],
                                actual[2],
                                actual[3],
                              ]
                              copia[pos] = val
                              return { ...prev, [letra]: copia }
                            })
                          }}
                          placeholder={`Selección ${letra}${pos + 1}...`}
                          className="w-full px-2.5 py-1.5 rounded-lg border bg-zinc-900 border-zinc-800"
                        />
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>

            <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5 text-xs">
              <p className="font-semibold text-sm text-orange-400">
                Goleadores ({borradorGoleadores.filter((g) => g.trim()).length}{' '}
                rellenos de {borradorGoleadores.length})
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {borradorGoleadores.map((jug, idx) => (
                  <div
                    key={`jug_admin_${idx}`}
                    className="flex items-center gap-1.5"
                  >
                    <span className="w-5 text-[11px] text-zinc-500 shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={jug}
                      onChange={(e) => {
                        const val = e.target.value
                        setBorradorGoleadores((prev) => {
                          const copia = [...prev]
                          copia[idx] = val
                          return copia
                        })
                      }}
                      placeholder="Jugador..."
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-zinc-900 border-zinc-800"
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ADMIN: CALENDARIO */}
        {adminActivo && pantalla === 'admin-calendario' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-zinc-900/80 border border-zinc-800 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-orange-400">
                  Calendario Oficial (Ordenado por Fecha)
                </h2>
                <p className="text-zinc-400">
                  Orden oficial UEFA EURO 2028. Puedes ajustar las horas de cada
                  partido.
                </p>
              </div>
              <div className="flex gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                {([1, 2, 3] as const).map((j) => (
                  <button
                    key={j}
                    type="button"
                    onClick={() => setJornadaCalendario(j)}
                    className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                      jornadaCalendario === j
                        ? 'bg-orange-600 text-white'
                        : 'text-zinc-300'
                    }`}
                  >
                    Jornada {j}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {partidosPorJornada[jornadaCalendario].map((partido) => (
                <div
                  key={partido.id}
                  className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center"
                >
                  <div className="lg:col-span-4 flex items-center gap-1.5">
                    <span className="text-zinc-500 w-6">#{partido.orden}</span>
                    <input
                      type="text"
                      value={partido.fecha}
                      onChange={(e) =>
                        actualizarDatosPartidoAdmin(
                          partido.id,
                          'fecha',
                          e.target.value
                        )
                      }
                      placeholder="Fecha"
                      className="flex-1 min-w-0 px-2 py-1 rounded border bg-zinc-900 border-zinc-800"
                    />
                    <input
                      type="text"
                      value={partido.hora}
                      onChange={(e) =>
                        actualizarDatosPartidoAdmin(
                          partido.id,
                          'hora',
                          e.target.value
                        )
                      }
                      placeholder="Hora"
                      className="w-16 px-2 py-1 rounded border bg-zinc-900 border-zinc-800"
                    />
                    <select
                      value={partido.grupo}
                      onChange={(e) =>
                        actualizarDatosPartidoAdmin(
                          partido.id,
                          'grupo',
                          e.target.value
                        )
                      }
                      className="w-14 px-1.5 py-1 rounded border bg-zinc-900 border-zinc-800"
                    >
                      {letrasGrupos.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-8 flex items-center gap-1.5">
                    <select
                      value={partido.local}
                      onChange={(e) =>
                        actualizarDatosPartidoAdmin(
                          partido.id,
                          'local',
                          e.target.value
                        )
                      }
                      className="flex-1 px-2 py-1 rounded border bg-zinc-900 border-zinc-800"
                    >
                      <option value="">— Local —</option>
                      {seleccionesTorneo.map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                    <span className="text-zinc-500">vs</span>
                    <select
                      value={partido.visitante}
                      onChange={(e) =>
                        actualizarDatosPartidoAdmin(
                          partido.id,
                          'visitante',
                          e.target.value
                        )
                      }
                      className="flex-1 px-2 py-1 rounded border bg-zinc-900 border-zinc-800"
                    >
                      <option value="">— Visitante —</option>
                      {seleccionesTorneo.map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ADMIN: RESULTADOS OFICIALES */}
        {adminActivo && pantalla === 'admin-resultados' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-zinc-900/80 border border-zinc-800 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-orange-400">
                Resultados Oficiales
              </h2>
              <div className="flex flex-wrap gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                {(
                  [
                    ['partidos', 'Partidos'],
                    ['grupos', 'Grupos'],
                    ['eliminatorias', 'Eliminatorias'],
                    ['equipos', 'GF / GC'],
                    ['extras', 'Goleadores y Extras'],
                  ] as const
                ).map(([id, etiqueta]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTabResultadosAdmin(id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      tabResultadosAdmin === id
                        ? 'bg-orange-600 text-white'
                        : 'text-zinc-300'
                    }`}
                  >
                    {etiqueta}
                  </button>
                ))}
              </div>
            </div>

            {tabResultadosAdmin === 'partidos' && (
              <div className="space-y-3">
                <div className="flex gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800 w-fit">
                  {([1, 2, 3] as const).map((j) => (
                    <button
                      key={j}
                      type="button"
                      onClick={() => setJornadaAdmin(j)}
                      className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                        jornadaAdmin === j
                          ? 'bg-orange-600 text-white'
                          : 'text-zinc-300'
                      }`}
                    >
                      Jornada {j}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {partidosPorJornada[jornadaAdmin].map((partido) => {
                    const signoOficial = calcularSignoDesdeMarcador(
                      partido.golesLocal ?? '',
                      partido.golesVisitante ?? ''
                    )
                    return (
                      <div
                        key={partido.id}
                        className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] text-zinc-400">
                            #{partido.orden} · {partido.fecha} · G.
                            {partido.grupo}
                          </p>
                          <p className="font-bold text-sm truncate">
                            {partido.local} vs {partido.visitante}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={0}
                            value={partido.golesLocal ?? ''}
                            onChange={(e) =>
                              actualizarResultadoPartido(
                                partido.id,
                                'local',
                                e.target.value
                              )
                            }
                            className="w-11 px-1.5 py-1 rounded border text-center font-bold bg-zinc-900 border-zinc-800"
                          />
                          <span>-</span>
                          <input
                            type="number"
                            min={0}
                            value={partido.golesVisitante ?? ''}
                            onChange={(e) =>
                              actualizarResultadoPartido(
                                partido.id,
                                'visitante',
                                e.target.value
                              )
                            }
                            className="w-11 px-1.5 py-1 rounded border text-center font-bold bg-zinc-900 border-zinc-800"
                          />
                          <span className="w-5 text-center font-bold text-orange-400">
                            {signoOficial || '—'}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {tabResultadosAdmin === 'grupos' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {letrasGrupos.map((letra) => {
                  const orden = resultadosOficiales.grupos[letra] ?? [
                    '',
                    '',
                    '',
                    '',
                  ]
                  const seleccionesDelGrupo = obtenerSeleccionesGrupo(
                    configTorneo,
                    letra
                  )
                  return (
                    <div
                      key={`of_grupo_${letra}`}
                      className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5"
                    >
                      <p className="font-bold text-orange-400">
                        Grupo {letra} (Oficial)
                      </p>
                      {[0, 1, 2, 3].map((pos) => {
                        const disponibles = opcionesSinDuplicados(
                          seleccionesDelGrupo,
                          orden,
                          pos
                        )
                        return (
                          <div key={pos} className="flex items-center gap-1.5">
                            <span className="w-5 text-zinc-400">{pos + 1}º</span>
                            <select
                              value={orden[pos] ?? ''}
                              onChange={(e) =>
                                actualizarGrupoOficial(letra, pos, e.target.value)
                              }
                              className="flex-1 px-2 py-1 rounded border bg-zinc-900 border-zinc-800"
                            >
                              <option value="">— Sin definir —</option>
                              {disponibles.map((sel) => (
                                <option key={sel} value={sel}>
                                  {sel}
                                </option>
                              ))}
                            </select>
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            )}

            {tabResultadosAdmin === 'eliminatorias' && (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                  <p className="font-bold text-orange-400">
                    Octavos oficiales (16 plazas · 8 pts c/u)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {resultadosOficiales.eliminatorias.octavos.map(
                      (val, idx) => {
                        const disponibles = opcionesSinDuplicados(
                          seleccionesTorneo,
                          resultadosOficiales.eliminatorias.octavos,
                          idx
                        )
                        return (
                          <select
                            key={`of_8_${idx}`}
                            value={val}
                            onChange={(e) =>
                              actualizarListaEliminatoriaOficial(
                                'octavos',
                                idx,
                                e.target.value
                              )
                            }
                            className="px-2 py-1 rounded border bg-zinc-900 border-zinc-800"
                          >
                            <option value="">Octavos {idx + 1}...</option>
                            {disponibles.map((sel) => (
                              <option key={sel} value={sel}>
                                {sel}
                              </option>
                            ))}
                          </select>
                        )
                      }
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                    <p className="font-bold text-orange-400">
                      Cuartos oficiales (8 plazas · 12 pts c/u)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {resultadosOficiales.eliminatorias.cuartos.map(
                        (val, idx) => {
                          const disponibles = opcionesSinDuplicados(
                            seleccionesTorneo,
                            resultadosOficiales.eliminatorias.cuartos,
                            idx
                          )
                          return (
                            <select
                              key={`of_4_${idx}`}
                              value={val}
                              onChange={(e) =>
                                actualizarListaEliminatoriaOficial(
                                  'cuartos',
                                  idx,
                                  e.target.value
                                )
                              }
                              className="px-2 py-1 rounded border bg-zinc-900 border-zinc-800"
                            >
                              <option value="">Cuartos {idx + 1}...</option>
                              {disponibles.map((sel) => (
                                <option key={sel} value={sel}>
                                  {sel}
                                </option>
                              ))}
                            </select>
                          )
                        }
                      )}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                    <p className="font-bold text-orange-400">
                      Semifinales oficiales (4 plazas · 15 pts c/u)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {resultadosOficiales.eliminatorias.semifinales.map(
                        (val, idx) => {
                          const disponibles = opcionesSinDuplicados(
                            seleccionesTorneo,
                            resultadosOficiales.eliminatorias.semifinales,
                            idx
                          )
                          return (
                            <select
                              key={`of_semi_${idx}`}
                              value={val}
                              onChange={(e) =>
                                actualizarListaEliminatoriaOficial(
                                  'semifinales',
                                  idx,
                                  e.target.value
                                )
                              }
                              className="px-2 py-1 rounded border bg-zinc-900 border-zinc-800"
                            >
                              <option value="">Semifinal {idx + 1}...</option>
                              {disponibles.map((sel) => (
                                <option key={sel} value={sel}>
                                  {sel}
                                </option>
                              ))}
                            </select>
                          )
                        }
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  <div>
                    <label className="block text-zinc-400 mb-1">3º Puesto</label>
                    <select
                      value={resultadosOficiales.eliminatorias.tercero}
                      onChange={(e) =>
                        setResultadosOficiales((prev) => ({
                          ...prev,
                          eliminatorias: {
                            ...prev.eliminatorias,
                            tercero: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border bg-zinc-950 border-zinc-800"
                    >
                      <option value="">—</option>
                      {opcionesSinDuplicados(
                        seleccionesTorneo,
                        [
                          resultadosOficiales.eliminatorias.tercero,
                          resultadosOficiales.eliminatorias.cuarto,
                        ],
                        0
                      ).map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-zinc-400 mb-1">4º Puesto</label>
                    <select
                      value={resultadosOficiales.eliminatorias.cuarto}
                      onChange={(e) =>
                        setResultadosOficiales((prev) => ({
                          ...prev,
                          eliminatorias: {
                            ...prev.eliminatorias,
                            cuarto: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border bg-zinc-950 border-zinc-800"
                    >
                      <option value="">—</option>
                      {opcionesSinDuplicados(
                        seleccionesTorneo,
                        [
                          resultadosOficiales.eliminatorias.tercero,
                          resultadosOficiales.eliminatorias.cuarto,
                        ],
                        1
                      ).map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-zinc-400 mb-1">
                      Finalista 1
                    </label>
                    <select
                      value={resultadosOficiales.eliminatorias.finalistas[0]}
                      onChange={(e) =>
                        setResultadosOficiales((prev) => ({
                          ...prev,
                          eliminatorias: {
                            ...prev.eliminatorias,
                            finalistas: [
                              e.target.value,
                              prev.eliminatorias.finalistas[1],
                            ],
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border bg-zinc-950 border-zinc-800"
                    >
                      <option value="">—</option>
                      {opcionesSinDuplicados(
                        seleccionesTorneo,
                        resultadosOficiales.eliminatorias.finalistas,
                        0
                      ).map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-zinc-400 mb-1">
                      Finalista 2
                    </label>
                    <select
                      value={resultadosOficiales.eliminatorias.finalistas[1]}
                      onChange={(e) =>
                        setResultadosOficiales((prev) => ({
                          ...prev,
                          eliminatorias: {
                            ...prev.eliminatorias,
                            finalistas: [
                              prev.eliminatorias.finalistas[0],
                              e.target.value,
                            ],
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border bg-zinc-950 border-zinc-800"
                    >
                      <option value="">—</option>
                      {opcionesSinDuplicados(
                        seleccionesTorneo,
                        resultadosOficiales.eliminatorias.finalistas,
                        1
                      ).map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-zinc-400 mb-1">
                      Subcampeón
                    </label>
                    <select
                      value={resultadosOficiales.eliminatorias.subcampeon}
                      onChange={(e) =>
                        setResultadosOficiales((prev) => ({
                          ...prev,
                          eliminatorias: {
                            ...prev.eliminatorias,
                            subcampeon: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border bg-zinc-950 border-zinc-800"
                    >
                      <option value="">—</option>
                      {opcionesSinDuplicados(
                        seleccionesTorneo,
                        [
                          resultadosOficiales.eliminatorias.campeon,
                          resultadosOficiales.eliminatorias.subcampeon,
                        ],
                        1
                      ).map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-orange-400 font-bold mb-1">
                      Campeón
                    </label>
                    <select
                      value={resultadosOficiales.eliminatorias.campeon}
                      onChange={(e) =>
                        setResultadosOficiales((prev) => ({
                          ...prev,
                          eliminatorias: {
                            ...prev.eliminatorias,
                            campeon: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 rounded border bg-zinc-950 border-orange-500/40"
                    >
                      <option value="">—</option>
                      {opcionesSinDuplicados(
                        seleccionesTorneo,
                        [
                          resultadosOficiales.eliminatorias.campeon,
                          resultadosOficiales.eliminatorias.subcampeon,
                        ],
                        0
                      ).map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {tabResultadosAdmin === 'equipos' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {seleccionesTorneo.map((sel) => {
                  const g = resultadosOficiales.golesSelecciones[sel] ?? {
                    gf: '',
                    gc: '',
                  }
                  return (
                    <div
                      key={`of_gol_${sel}`}
                      className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium truncate">{sel}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] text-zinc-400">GF</span>
                        <input
                          type="number"
                          min={0}
                          value={g.gf}
                          onChange={(e) =>
                            actualizarGolesSeleccionOficial(
                              sel,
                              'gf',
                              e.target.value
                            )
                          }
                          className="w-11 px-1 py-1 rounded border text-center bg-zinc-900 border-zinc-800"
                        />
                        <span className="text-[10px] text-zinc-400">GC</span>
                        <input
                          type="number"
                          min={0}
                          value={g.gc}
                          onChange={(e) =>
                            actualizarGolesSeleccionOficial(
                              sel,
                              'gc',
                              e.target.value
                            )
                          }
                          className="w-11 px-1 py-1 rounded border text-center bg-zinc-900 border-zinc-800"
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {tabResultadosAdmin === 'extras' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {goleadoresTorneo.map((jug) => (
                    <div
                      key={`of_jug_${jug}`}
                      className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{jug}</span>
                      <input
                        type="number"
                        min={0}
                        value={resultadosOficiales.goleadores[jug] ?? ''}
                        onChange={(e) =>
                          actualizarGolesJugadorOficial(jug, e.target.value)
                        }
                        className="w-12 px-1 py-1 rounded border text-center bg-zinc-900 border-zinc-800"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {(
                    [
                      ['masGoleada', 'Más goleada'],
                      ['menosGoleada', 'Menos goleada'],
                      ['masGoleadora', 'Más goleadora'],
                      ['menosGoleadora', 'Menos goleadora'],
                    ] as const
                  ).map(([campo, etiqueta]) => (
                    <div key={`of_${campo}`}>
                      <label className="block text-zinc-400 mb-1">
                        {etiqueta}
                      </label>
                      <select
                        value={resultadosOficiales.extras[campo]}
                        onChange={(e) =>
                          setResultadosOficiales((prev) => ({
                            ...prev,
                            extras: {
                              ...prev.extras,
                              [campo]: e.target.value,
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded border bg-zinc-950 border-zinc-800"
                      >
                        <option value="">—</option>
                        {seleccionesTorneo.map((sel) => (
                          <option key={sel} value={sel}>
                            {sel}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ['balonOro', 'Balón de Oro'],
                      ['botaOro', 'Bota de Oro'],
                      ['guanteOro', 'Guante de Oro'],
                    ] as const
                  ).map(([campo, etiqueta]) => (
                    <div key={`of_${campo}`}>
                      <label className="block text-zinc-400 mb-1">
                        {etiqueta}
                      </label>
                      <input
                        type="text"
                        value={resultadosOficiales.extras[campo]}
                        onChange={(e) =>
                          setResultadosOficiales((prev) => ({
                            ...prev,
                            extras: {
                              ...prev.extras,
                              [campo]: e.target.value,
                            },
                          }))
                        }
                        placeholder="Jugador oficial..."
                        className="w-full px-2.5 py-1.5 rounded border bg-zinc-950 border-zinc-800"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ADMIN: PARTICIPANTES Y SOLICITUDES */}
        {adminActivo && pantalla === 'admin-participantes' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-zinc-900/80 border border-zinc-800 space-y-3 text-xs">
            <h2 className="text-lg font-bold text-orange-400">
              Participantes y Solicitudes ({participantes.length})
            </h2>
            {participantes.length === 0 ? (
              <p className="text-zinc-400">
                Todavía no hay solicitudes ni participantes registrados.
              </p>
            ) : (
              <div className="space-y-2">
                {participantes.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-sm text-white">{p.nombre}</p>
                      <p className="text-zinc-400">
                        {!p.aprobado
                          ? 'Pendiente de aceptar solicitud'
                          : !p.activado
                            ? `Código de activación: ${p.codigoActivacion}`
                            : 'Cuenta activa'}
                        {p.codigoRecuperacion
                          ? ` · Código recuperación: ${p.codigoRecuperacion}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!p.aprobado && (
                        <button
                          type="button"
                          onClick={() => aceptarSolicitudAdmin(p.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-bold cursor-pointer"
                        >
                          Aceptar y dar código
                        </button>
                      )}
                      {p.aprobado && !p.activado && p.codigoActivacion && (
                        <button
                          type="button"
                          onClick={() => copiarCodigo(p.id, p.codigoActivacion)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          {codigoCopiadoId === p.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{p.codigoActivacion}</span>
                            </>
                          )}
                        </button>
                      )}
                      {p.activado && (
                        <button
                          type="button"
                          onClick={() => generarCodigoRecuperacionAdmin(p.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 font-semibold cursor-pointer"
                        >
                          Código nueva clave
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => eliminarParticipanteAdmin(p.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 font-semibold cursor-pointer"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ADMIN: PAGOS */}
        {adminActivo && pantalla === 'admin-pagos' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-zinc-900/80 border border-zinc-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-orange-400">
                Pagos de Participantes
              </h2>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-zinc-950 border border-zinc-800 text-emerald-400">
                {pagadosCount} / {participantes.length} pagados
              </span>
            </div>

            {participantes.length === 0 ? (
              <p className="text-sm text-zinc-400">
                Todavía no hay participantes registrados.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {participantes.map((p) => {
                  const estaPagado = Boolean(p.pagado)
                  return (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-3"
                    >
                      <p className="font-bold text-sm text-white truncate">
                        {p.nombre}
                      </p>
                      <button
                        type="button"
                        onClick={() => alternarEstadoPago(p.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer shrink-0 ${
                          estaPagado
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-400'
                        }`}
                      >
                        {estaPagado ? 'Pagado' : 'No pagado'}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* ADMIN: PREMIOS */}
        {adminActivo && pantalla === 'admin-premios' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-zinc-900/80 border border-zinc-800 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-orange-400">
                Reparto de Premios (%)
              </h2>
              <span className="font-bold text-emerald-400">
                Suma: {formatearPct(sumaPorcentajes)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {(
                [
                  ['primero', '1º puesto (%)'],
                  ['segundo', '2º puesto (%)'],
                  ['tercero', '3º puesto (%)'],
                  ['cuarto', '4º puesto (%)'],
                  ['quinto', '5º puesto (%)'],
                ] as const
              ).map(([clave, etiqueta]) => (
                <div
                  key={clave}
                  className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1"
                >
                  <label className="block text-zinc-400">{etiqueta}</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={configTorneo.porcentajesPremios[clave]}
                    onChange={(e) =>
                      actualizarPorcentajeAdmin(clave, e.target.value)
                    }
                    className="w-full px-2.5 py-1.5 rounded border font-bold bg-zinc-900 border-zinc-800"
                  />
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Barra de navegación inferior fija */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-800 bg-zinc-900/95 backdrop-blur-md"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex w-full max-w-md md:max-w-5xl justify-around px-2 py-2">
          {PANTALLAS_PRINCIPALES.filter(
            (p) => p.id !== 'ficha' || mostrarMiFicha
          ).map((p) => {
            const activo = pantalla === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => irA(p.id)}
                aria-label={p.titulo}
                className={`flex flex-1 flex-col items-center gap-1 py-1 text-xs font-medium transition cursor-pointer ${
                  activo
                    ? 'text-blue-600'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <p.icono
                  className={`h-5 w-5 ${activo ? 'scale-110' : ''} transition-transform`}
                />
                <span>{p.titulo}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* Modal de acceso obligatorio (SIN opción de entrar sin cuenta) */}
      {mostrarGateInicial && (
        <div className="fixed inset-0 z-40 bg-[#0B1120]/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl p-6 bg-zinc-900 border border-zinc-800 space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-orange-400" />
              <h2 className="font-bold text-base text-white">
                Acceso a {configTorneo.nombreTorneo}
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800 text-xs">
              <button
                type="button"
                onClick={() => setVistaModalAcceso('login')}
                className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
                  vistaModalAcceso === 'login'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => setVistaModalAcceso('pedir')}
                className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
                  vistaModalAcceso === 'pedir'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400'
                }`}
              >
                Pedir acceso
              </button>
              <button
                type="button"
                onClick={() => setVistaModalAcceso('estado')}
                className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
                  vistaModalAcceso === 'estado'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400'
                }`}
              >
                Activar código
              </button>
              <button
                type="button"
                onClick={() => setVistaModalAcceso('recuperar')}
                className={`flex-1 py-2 rounded-lg font-semibold cursor-pointer ${
                  vistaModalAcceso === 'recuperar'
                    ? 'bg-orange-600 text-white'
                    : 'text-zinc-400'
                }`}
              >
                Clave
              </button>
            </div>

            {errorModalAcceso && (
              <p className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
                {errorModalAcceso}
              </p>
            )}
            {infoModalAcceso && (
              <p className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300">
                {infoModalAcceso}
              </p>
            )}

            {vistaModalAcceso === 'login' && (
              <form onSubmit={iniciarSesionJugador} className="space-y-3">
                <input
                  type="text"
                  value={nombreLogin}
                  onChange={(e) => setNombreLogin(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <input
                  type="password"
                  value={passwordLogin}
                  onChange={(e) => setPasswordLogin(e.target.value)}
                  placeholder="Tu contraseña"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
                >
                  Iniciar sesión como Jugador
                </button>
              </form>
            )}

            {vistaModalAcceso === 'pedir' && (
              <form onSubmit={enviarSolicitudAcceso} className="space-y-3">
                <input
                  type="text"
                  value={nombreSolicitud}
                  onChange={(e) => setNombreSolicitud(e.target.value)}
                  placeholder="Tu nombre para pedir acceso"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
                >
                  Solicitar entrar en la porra
                </button>
              </form>
            )}

            {vistaModalAcceso === 'estado' && (
              <form onSubmit={completarActivacionCuenta} className="space-y-3">
                <p className="text-xs text-zinc-400">
                  {solicitudActual
                    ? `Solicitud de ${solicitudActual.nombre}: ${
                        solicitudActual.aprobado
                          ? 'Aceptada (introduce el código de 6 dígitos)'
                          : 'Pendiente de aprobación por el administrador'
                      }`
                    : 'Si ya te aceptó el admin, introduce el código y crea tu contraseña:'}
                </p>
                <input
                  type="text"
                  value={codigoActivacionInput}
                  onChange={(e) => setCodigoActivacionInput(e.target.value)}
                  placeholder="Código de 6 dígitos"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <input
                  type="password"
                  value={passwordNueva}
                  onChange={(e) => setPasswordNueva(e.target.value)}
                  placeholder="Nueva contraseña (mín. 4 caracteres)"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <input
                  type="password"
                  value={passwordRepetida}
                  onChange={(e) => setPasswordRepetida(e.target.value)}
                  placeholder="Repite la contraseña"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
                >
                  Activar mi cuenta
                </button>
              </form>
            )}

            {vistaModalAcceso === 'recuperar' && (
              <form onSubmit={cambiarPasswordConCodigo} className="space-y-3">
                <input
                  type="text"
                  value={nombreRecuperar}
                  onChange={(e) => setNombreRecuperar(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <input
                  type="text"
                  value={codigoRecuperarInput}
                  onChange={(e) => setCodigoRecuperarInput(e.target.value)}
                  placeholder="Código de recuperación del admin"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <input
                  type="password"
                  value={passwordNueva}
                  onChange={(e) => setPasswordNueva(e.target.value)}
                  placeholder="Nueva contraseña"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <input
                  type="password"
                  value={passwordRepetida}
                  onChange={(e) => setPasswordRepetida(e.target.value)}
                  placeholder="Repite la contraseña"
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-zinc-950 border-zinc-800"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
                >
                  Guardar nueva contraseña
                </button>
              </form>
            )}

            <div className="border-t border-zinc-800 pt-3 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setPinInput('')
                  setPinError('')
                  setPinModalAbierto(true)
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Soy Administrador</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal PIN de Administrador */}
      {pinModalAbierto && !adminActivo && (
        <div className="fixed inset-0 z-50 bg-[#0B1120]/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
              <Lock className="h-6 w-6" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-white">
                Zona de administrador
              </h2>
              <p className="text-xs text-zinc-400">
                Introduce el PIN de administrador para gestionar la porra.
              </p>
            </div>
            <form onSubmit={comprobarPinAdmin} className="space-y-3">
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 8))
                  }
                  placeholder="PIN"
                  style={{ fontSize: '16px' }}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-3.5 text-center text-base tracking-[0.3em] text-white placeholder-zinc-500 placeholder:tracking-normal focus:border-emerald-500 focus:outline-none"
                />
              </div>
              {pinError && (
                <p className="rounded-lg bg-rose-500/15 p-2.5 text-left text-xs text-rose-400">
                  {pinError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPinModalAbierto(false)}
                  className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Desbloquear</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cambiar PIN de Administrador */}
      {cambiandoPin && (
        <div className="fixed inset-0 z-50 bg-[#0B1120]/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
            <h2 className="text-base font-bold text-white">
              Cambiar PIN de Administrador
            </h2>
            <form onSubmit={guardarNuevoPinAdmin} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                value={nuevoPin1}
                onChange={(e) =>
                  setNuevoPin1(e.target.value.replace(/\D/g, '').slice(0, 8))
                }
                placeholder="Nuevo PIN (4-8 números)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
              />
              <input
                type="password"
                inputMode="numeric"
                value={nuevoPin2}
                onChange={(e) =>
                  setNuevoPin2(e.target.value.replace(/\D/g, '').slice(0, 8))
                }
                placeholder="Repite el nuevo PIN"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white"
              />
              {errorCambioPin && (
                <p className="text-xs text-rose-400">{errorCambioPin}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCambiandoPin(false)}
                  className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-orange-600 text-xs font-bold text-white cursor-pointer"
                >
                  Guardar PIN
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default App