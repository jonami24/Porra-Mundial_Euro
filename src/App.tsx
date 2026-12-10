import { useEffect, useMemo, useState } from 'react'
import {
  Trophy,
  ListOrdered,
  ClipboardList,
  Shield,
  Home,
  Lock,
  Unlock,
  Users,
  Calendar,
  RotateCcw,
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
  SlidersHorizontal,
} from 'lucide-react'
import {
  PUNTOS_POR_DEFECTO,
  PORCENTAJES_PREMIOS_DEFECTO,
  PREAJUSTES_TORNEO,
  obtenerLetrasGrupos,
  obtenerSeleccionesPorConfig,
  obtenerGoleadoresPorConfig,
  obtenerPartidosIniciales,
  calcularSignoDesdeMarcador,
  crearFichaVacia,
  crearResultadosOficialesVacios,
  type ConfiguracionTorneo,
  type FichaPronostico,
  type ModoTorneo,
  type Participante,
  type PartidoPlantilla,
  type PorcentajesPremios,
  type PronosticoEliminatorias,
  type ResultadosOficiales,
  type Signo,
} from './data/mundialData'

type SeccionApp =
  | 'inicio'
  | 'partidos'
  | 'grupos'
  | 'eliminatorias'
  | 'equipos'
  | 'extras'
  | 'clasificacion'
  | 'participantes'
  | 'admin'

type TabPanelAdmin = 'usuarios' | 'torneo' | 'plantilla' | 'resultados'

type TabResultadosAdmin =
  | 'partidos'
  | 'grupos'
  | 'eliminatorias'
  | 'equipos'
  | 'extras'

type VistaModalAcceso = 'login' | 'pedir' | 'estado' | 'recuperar'

interface EstadoGuardado {
  configTorneo: ConfiguracionTorneo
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

const STORAGE_KEY = 'porra_euro_mundial_plantilla_v2'
const SOLICITUD_LOCAL_KEY = 'porra_euro_mundial_solicitud_id'
const ADMIN_PIN = '2026'

function generarCodigo6(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

function normTxt(v: string | undefined): string {
  return (v ?? '').trim().toLowerCase()
}

function formatearPct(valor: number): string {
  return `${String(valor).replace('.', ',')}%`
}

function normalizarFicha(
  ficha: Partial<FichaPronostico> | undefined,
  config: ConfiguracionTorneo
): FichaPronostico {
  const base = crearFichaVacia(config)
  if (!ficha) return base
  return {
    partidos: { ...base.partidos, ...(ficha.partidos ?? {}) },
    grupos: { ...base.grupos, ...(ficha.grupos ?? {}) },
    eliminatorias: {
      ...base.eliminatorias,
      ...(ficha.eliminatorias ?? {}),
      dieciseisavos:
        ficha.eliminatorias?.dieciseisavos?.length === 32
          ? ficha.eliminatorias.dieciseisavos
          : base.eliminatorias.dieciseisavos,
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
  config: ConfiguracionTorneo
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

function cargarEstadoGuardado(): EstadoGuardado | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as EstadoGuardado
    const config: ConfiguracionTorneo = {
      ...PREAJUSTES_TORNEO.mundial,
      ...(parsed.configTorneo ?? {}),
      porcentajesPremios: {
        ...PORCENTAJES_PREMIOS_DEFECTO,
        ...(parsed.configTorneo?.porcentajesPremios ?? {}),
      },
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
            codigoActivacion: p.codigoActivacion ?? '',
            codigoRecuperacion: p.codigoRecuperacion ?? '',
            pronostico: normalizarFicha(p.pronostico, config),
          }))
        : [],
      partidos: Array.isArray(parsed.partidos)
        ? parsed.partidos
        : obtenerPartidosIniciales(config),
      resultadosOficiales: normalizarResultadosOficiales(
        parsed.resultadosOficiales,
        config
      ),
    }
  } catch {
    return null
  }
}

export function App() {
  const estadoInicial = useMemo(() => cargarEstadoGuardado(), [])

  const [seccion, setSeccion] = useState<SeccionApp>('inicio')
  const [menuAbierto, setMenuAbierto] = useState<boolean>(false)
  const [jornadaActiva, setJornadaActiva] = useState<1 | 2 | 3>(1)
  const [jornadaAdmin, setJornadaAdmin] = useState<1 | 2 | 3>(1)
  const [tabPanelAdmin, setTabPanelAdmin] = useState<TabPanelAdmin>('usuarios')
  const [tabResultadosAdmin, setTabResultadosAdmin] =
    useState<TabResultadosAdmin>('partidos')
  const [esAdmin, setEsAdmin] = useState<boolean>(false)
  const [seccionPendienteAdmin, setSeccionPendienteAdmin] =
    useState<TabPanelAdmin | null>(null)
  const [mostrarLoginAdmin, setMostrarLoginAdmin] = useState<boolean>(false)
  const [pinInput, setPinInput] = useState<string>('')
  const [pinError, setPinError] = useState<boolean>(false)

  const [configTorneo, setConfigTorneo] = useState<ConfiguracionTorneo>(
    () => estadoInicial?.configTorneo ?? PREAJUSTES_TORNEO.mundial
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
        estadoInicial?.configTorneo ?? PREAJUSTES_TORNEO.mundial
      )
  )
  const [resultadosOficiales, setResultadosOficiales] =
    useState<ResultadosOficiales>(
      () =>
        estadoInicial?.resultadosOficiales ??
        crearResultadosOficialesVacios(
          estadoInicial?.configTorneo ?? PREAJUSTES_TORNEO.mundial
        )
    )
  const [jugadorSeleccionadoId, setJugadorSeleccionadoId] = useState<string>(
    () =>
      estadoInicial?.participantes?.find((p) => p.aprobado && p.activado)?.id ??
      ''
  )
  const [fechaTablaDiaria, setFechaTablaDiaria] = useState<string>('Día 1')

  const [solicitudPendienteId, setSolicitudPendienteId] = useState<string>(
    () => window.localStorage.getItem(SOLICITUD_LOCAL_KEY) ?? ''
  )
  const [mostrarModalAcceso, setMostrarModalAcceso] = useState<boolean>(true)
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

  const [usuarioActivoId, setUsuarioActivoId] = useState<string>('')
  const [fichaForm, setFichaForm] = useState<FichaPronostico>(() =>
    crearFichaVacia(estadoInicial?.configTorneo ?? PREAJUSTES_TORNEO.mundial)
  )
  const [mensajeForm, setMensajeForm] = useState<string>('')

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

  const usuarioActivo = useMemo(
    () => participantes.find((p) => p.id === usuarioActivoId) ?? null,
    [participantes, usuarioActivoId]
  )

  const solicitudActual = useMemo(
    () =>
      participantes.find(
        (p) => p.id === solicitudPendienteId && !p.activado
      ) ?? null,
    [participantes, solicitudPendienteId]
  )

  const puedeEditarFicha = Boolean(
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
    () => obtenerSeleccionesPorConfig(configTorneo),
    [configTorneo]
  )

  const goleadoresTorneo = useMemo(
    () => obtenerGoleadoresPorConfig(configTorneo),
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
    if (participantesAprobados.length > 0 && !jugadorSeleccionadoId) {
      setJugadorSeleccionadoId(participantesAprobados[0].id)
    }
  }, [participantesAprobados, jugadorSeleccionadoId])

  const navegar = (destino: SeccionApp, tabAdmin?: TabPanelAdmin) => {
    setMenuAbierto(false)
    if (destino === 'admin') {
      if (esAdmin) {
        if (tabAdmin) setTabPanelAdmin(tabAdmin)
        setMensajeForm('')
        setSeccion('admin')
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        setSeccionPendienteAdmin(tabAdmin ?? 'usuarios')
        setMostrarLoginAdmin(true)
        setPinInput('')
        setPinError(false)
      }
      return
    }
    setMensajeForm('')
    setSeccion(destino)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const abrirModalAcceso = (vistaInicial?: VistaModalAcceso) => {
    setMenuAbierto(false)
    setErrorModalAcceso('')
    setInfoModalAcceso('')
    setPasswordLogin('')
    setCodigoActivacionInput('')
    setPasswordNueva('')
    setPasswordRepetida('')
    setCodigoRecuperarInput('')
    if (vistaInicial) {
      setVistaModalAcceso(vistaInicial)
    } else if (solicitudActual) {
      setVistaModalAcceso('estado')
    } else {
      setVistaModalAcceso('login')
    }
    setMostrarModalAcceso(true)
  }

  const copiarCodigo = async (id: string, codigo: string) => {
    try {
      await navigator.clipboard.writeText(codigo)
      setCodigoCopiadoId(id)
      window.setTimeout(() => setCodigoCopiadoId(''), 2000)
    } catch {
      // Ignora si el navegador bloquea portapapeles
    }
  }

  const aplicarConfigTorneo = (nuevaConfig: ConfiguracionTorneo) => {
    setConfigTorneo(nuevaConfig)
    setPartidos(obtenerPartidosIniciales(nuevaConfig))
    setFichaForm(crearFichaVacia(nuevaConfig))
    setResultadosOficiales(crearResultadosOficialesVacios(nuevaConfig))
  }

  const cambiarModoPreajustado = (
    modo: Exclude<ModoTorneo, 'personalizado'>
  ) => {
    aplicarConfigTorneo({
      ...PREAJUSTES_TORNEO[modo],
      porcentajesPremios: { ...configTorneo.porcentajesPremios },
    })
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

  const actualizarNombreSeleccionAdmin = (index: number, nuevoNombre: string) => {
    setConfigTorneo((prev) => {
      const lista = obtenerSeleccionesPorConfig(prev)
      const anterior = lista[index]
      const copia = [...lista]
      copia[index] = nuevoNombre
      const actualizada: ConfiguracionTorneo = {
        ...prev,
        selecciones: copia,
      }
      if (anterior && nuevoNombre.trim()) {
        setPartidos((prevPartidos) =>
          prevPartidos.map((part) => ({
            ...part,
            local: part.local === anterior ? nuevoNombre : part.local,
            visitante:
              part.visitante === anterior ? nuevoNombre : part.visitante,
          }))
        )
      }
      return actualizada
    })
  }

  const actualizarNombreGoleadorAdmin = (index: number, nuevoNombre: string) => {
    setConfigTorneo((prev) => {
      const lista = obtenerGoleadoresPorConfig(prev)
      const copia = [...lista]
      copia[index] = nuevoNombre
      return {
        ...prev,
        goleadores: copia,
      }
    })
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

  const comprobarPinAdmin = (e: React.FormEvent) => {
    e.preventDefault()
    if (pinInput.trim() === ADMIN_PIN) {
      const tabDestino = seccionPendienteAdmin ?? 'usuarios'
      setEsAdmin(true)
      setTabPanelAdmin(tabDestino)
      setSeccionPendienteAdmin(null)
      setMostrarLoginAdmin(false)
      setMostrarModalAcceso(false)
      setPinInput('')
      setPinError(false)
      setSeccion('admin')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      setPinError(true)
    }
  }

  const cerrarSesionAdmin = () => {
    setEsAdmin(false)
    setSeccionPendienteAdmin(null)
    if (seccion === 'admin') {
      setSeccion('inicio')
    }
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
    setUsuarioActivoId(solicitudActual.id)
    setFichaForm(fichaInicial)
    setMostrarModalAcceso(false)
    setMensajeForm(
      `¡Cuenta activada, ${solicitudActual.nombre}! Ya puedes rellenar tu pronóstico.`
    )
    navegar('partidos')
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

    setUsuarioActivoId(encontrado.id)
    setFichaForm(normalizarFicha(encontrado.pronostico, configTorneo))
    setNombreLogin('')
    setPasswordLogin('')
    setMostrarModalAcceso(false)
    setMensajeForm(`Sesión iniciada como ${encontrado.nombre}.`)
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
    setUsuarioActivoId(encontrado.id)
    setFichaForm(normalizarFicha(encontrado.pronostico, configTorneo))
    setMostrarModalAcceso(false)
    setMensajeForm(
      `Contraseña actualizada para ${encontrado.nombre}. Sesión iniciada.`
    )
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
    setParticipantes((prev) => prev.filter((p) => p.id !== id))
    if (usuarioActivoId === id) {
      setUsuarioActivoId('')
    }
    if (solicitudPendienteId === id) {
      setSolicitudPendienteId('')
      window.localStorage.removeItem(SOLICITUD_LOCAL_KEY)
    }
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
      'dieciseisavos' | 'octavos' | 'cuartos' | 'semifinales'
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
      `Pronóstico guardado para ${usuarioActivo.nombre}. Permanecerá oculto hasta que se cierre el plazo.`
    )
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
      'dieciseisavos' | 'octavos' | 'cuartos' | 'semifinales'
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

  const limpiarDatos = () => {
    setParticipantes([])
    setJugadorSeleccionadoId('')
    setUsuarioActivoId('')
    setSolicitudPendienteId('')
    window.localStorage.removeItem(SOLICITUD_LOCAL_KEY)
    setPartidos(obtenerPartidosIniciales(configTorneo))
    setFichaForm(crearFichaVacia(configTorneo))
    setResultadosOficiales(crearResultadosOficialesVacios(configTorneo))
  }

  const resetearTodo = () => {
    window.localStorage.removeItem(STORAGE_KEY)
    window.localStorage.removeItem(SOLICITUD_LOCAL_KEY)
    const base = PREAJUSTES_TORNEO.mundial
    setConfigTorneo(base)
    setPlazoCerrado(false)
    setParticipantes([])
    setJugadorSeleccionadoId('')
    setUsuarioActivoId('')
    setSolicitudPendienteId('')
    setPartidos(obtenerPartidosIniciales(base))
    setFichaForm(crearFichaVacia(base))
    setResultadosOficiales(crearResultadosOficialesVacios(base))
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
      resultadosOficiales.eliminatorias.dieciseisavos,
      p.pronostico.eliminatorias.dieciseisavos,
      PUNTOS_POR_DEFECTO.dieciseisavos
    )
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

  const bloquesPronostico: ReadonlyArray<{
    id: SeccionApp
    etiqueta: string
    subtitulo: string
  }> = [
    {
      id: 'partidos',
      etiqueta: 'Partidos (J1, J2, J3)',
      subtitulo: 'Marcadores y signos 1/X/2',
    },
    {
      id: 'grupos',
      etiqueta: 'Grupos',
      subtitulo: 'Orden del 1º al 4º por grupo',
    },
    {
      id: 'eliminatorias',
      etiqueta: 'Eliminatorias',
      subtitulo: 'Cruces, semifinales y campeón',
    },
    {
      id: 'equipos',
      etiqueta: 'Equipos GF/GC',
      subtitulo: 'Goles a favor y en contra',
    },
    {
      id: 'extras',
      etiqueta: 'Goleadores y Extras',
      subtitulo: 'Goles de jugadores y premios',
    },
  ]

  const seccionesConsulta: ReadonlyArray<{
    id: SeccionApp
    etiqueta: string
    subtitulo: string
  }> = [
    {
      id: 'inicio',
      etiqueta: 'Inicio',
      subtitulo: 'Resumen y accesos rápidos',
    },
    {
      id: 'clasificacion',
      etiqueta: 'Clasificación',
      subtitulo: 'Puntos, bonus y reparto',
    },
    {
      id: 'participantes',
      etiqueta: 'Participantes',
      subtitulo: 'Fichas y tabla diaria',
    },
  ]

  const esBloquePronostico = bloquesPronostico.some((b) => b.id === seccion)

  const tituloCabeceraMovil = useMemo(() => {
    if (seccion === 'admin') return 'Admin'
    const todos = [...seccionesConsulta, ...bloquesPronostico]
    return todos.find((item) => item.id === seccion)?.etiqueta ?? 'Inicio'
  }, [seccion])

  return (
    <div className="min-h-screen pb-24 md:pb-16 bg-[#0b0d10] text-[#f3f4f6]">
      <header className="sticky top-0 z-20 bg-[#0b0d10]/95 backdrop-blur border-b border-white/10">
        <div className="max-w-md md:max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden md:flex w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/30 items-center justify-center text-orange-400 shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="md:hidden font-bold text-lg tracking-tight truncate">
                  {tituloCabeceraMovil}
                </h1>
                <h1 className="hidden md:block font-extrabold text-lg tracking-tight truncate">
                  {configTorneo.nombreTorneo}
                </h1>
                <span className="hidden md:inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {plazoCerrado ? 'Cerrada' : 'Abierta'}
                </span>
              </div>
              <p className="hidden md:block text-xs text-zinc-400 truncate">
                {seleccionesTorneo.length} selecciones · Grupos{' '}
                {letrasGrupos[0]}–{letrasGrupos[letrasGrupos.length - 1]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => abrirModalAcceso()}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center gap-1.5"
              style={{
                backgroundColor: usuarioActivo
                  ? 'rgba(16, 185, 129, 0.14)'
                  : '#14181f',
                borderColor: usuarioActivo
                  ? 'rgba(16, 185, 129, 0.4)'
                  : 'rgba(255, 255, 255, 0.1)',
                color: usuarioActivo ? '#6ee7b7' : '#e4e4e7',
              }}
            >
              <User className="w-3.5 h-3.5" />
              <span className="max-w-[90px] truncate">
                {usuarioActivo ? usuarioActivo.nombre : 'Entrar'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navegar('admin')}
              className="hidden md:flex px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer items-center gap-1.5"
              style={{
                backgroundColor:
                  seccion === 'admin' || esAdmin
                    ? 'rgba(249, 115, 22, 0.18)'
                    : '#14181f',
                borderColor:
                  seccion === 'admin' || esAdmin
                    ? 'rgba(249, 115, 22, 0.5)'
                    : 'rgba(255, 255, 255, 0.1)',
                color: seccion === 'admin' || esAdmin ? '#fb923c' : '#e4e4e7',
              }}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{esAdmin ? 'Admin activo' : 'Admin'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuAbierto((prev) => !prev)}
              aria-label="Abrir menú de secciones"
              className="md:hidden p-2 rounded-xl bg-[#14181f] border border-white/10 text-zinc-200 hover:border-orange-500/40 cursor-pointer"
            >
              {menuAbierto ? (
                <X className="w-4 h-4 text-orange-400" />
              ) : (
                <Menu className="w-4 h-4 text-orange-400" />
              )}
            </button>
          </div>
        </div>

        <div className="hidden md:block max-w-6xl mx-auto px-4 pb-3">
          <nav className="flex flex-wrap items-center gap-1.5">
            {seccionesConsulta.map((item) => {
              const activa = seccion === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => navegar(item.id)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer"
                  style={{
                    backgroundColor: activa ? '#ea580c' : '#14181f',
                    borderColor: activa
                      ? '#f97316'
                      : 'rgba(255, 255, 255, 0.08)',
                    color: activa ? '#ffffff' : '#d4d4d8',
                  }}
                >
                  {item.etiqueta}
                </button>
              )
            })}

            <span className="h-5 w-px bg-white/10 mx-1" />

            {bloquesPronostico.map((item) => {
              const activa = seccion === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => navegar(item.id)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer"
                  style={{
                    backgroundColor: activa ? '#ea580c' : '#14181f',
                    borderColor: activa
                      ? '#f97316'
                      : 'rgba(255, 255, 255, 0.08)',
                    color: activa ? '#ffffff' : '#d4d4d8',
                  }}
                >
                  {item.etiqueta}
                </button>
              )
            })}
          </nav>
        </div>

        {menuAbierto && (
          <div className="md:hidden border-t border-white/10 bg-[#0f1319]">
            <div className="max-w-md mx-auto px-4 py-3 space-y-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-orange-400 mb-1.5">
                  Pronóstico por bloques
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {bloquesPronostico.map((item) => {
                    const activa = seccion === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navegar(item.id)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-left border flex items-center justify-between gap-2 cursor-pointer"
                        style={{
                          backgroundColor: activa
                            ? 'rgba(234, 88, 12, 0.22)'
                            : '#14181f',
                          borderColor: activa
                            ? 'rgba(249, 115, 22, 0.5)'
                            : 'rgba(255, 255, 255, 0.08)',
                        }}
                      >
                        <span className="text-xs font-bold text-white">
                          {item.etiqueta}
                        </span>
                        <span className="text-[11px] text-zinc-400 truncate">
                          {item.subtitulo}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Porra y administración
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => navegar('participantes')}
                    className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#14181f] border border-white/10 text-left cursor-pointer"
                  >
                    Participantes
                  </button>
                  <button
                    type="button"
                    onClick={() => navegar('admin', 'resultados')}
                    className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#14181f] border border-white/10 text-orange-300 text-left cursor-pointer"
                  >
                    Corregir resultados
                  </button>
                  <button
                    type="button"
                    onClick={() => navegar('admin', 'usuarios')}
                    className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#14181f] border border-white/10 text-left cursor-pointer"
                  >
                    Usuarios y Plazo
                  </button>
                  <button
                    type="button"
                    onClick={() => navegar('admin', 'plantilla')}
                    className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#14181f] border border-white/10 text-left cursor-pointer"
                  >
                    Equipos y Goleadores
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-md md:max-w-6xl mx-auto px-4 pt-5 space-y-4">
        {mensajeForm && (
          <div className="p-3.5 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-200 flex items-center gap-2 text-xs sm:text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-orange-400" />
            <span>{mensajeForm}</span>
          </div>
        )}

        {esBloquePronostico && (
          <div className="rounded-2xl p-3 bg-[#14181f] border border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {bloquesPronostico.map((bloque) => {
                const activa = seccion === bloque.id
                return (
                  <button
                    key={bloque.id}
                    type="button"
                    onClick={() => navegar(bloque.id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{
                      backgroundColor: activa ? '#ea580c' : '#0f1319',
                      borderColor: activa
                        ? '#f97316'
                        : 'rgba(255, 255, 255, 0.08)',
                      color: activa ? '#ffffff' : '#d4d4d8',
                    }}
                  >
                    {bloque.etiqueta}
                  </button>
                )
              })}
            </div>
            <span className="text-[11px] text-zinc-400">
              {puedeEditarFicha
                ? `Editando ficha de ${usuarioActivo?.nombre}`
                : plazoCerrado
                  ? 'Plazo cerrado'
                  : 'Inicia sesión para guardar'}
            </span>
          </div>
        )}

        {seccion === 'inicio' && (
          <div className="space-y-4">
            <section className="rounded-2xl p-5 bg-[#14181f] border border-orange-500/25 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30 truncate">
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{configTorneo.nombreTorneo}</span>
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#0f1319] text-zinc-300 border border-white/10 shrink-0">
                  {plazoCerrado ? 'Cerrado' : 'Abierto'}
                </span>
              </div>

              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  {usuarioActivo
                    ? `¡Hola, ${usuarioActivo.nombre}!`
                    : 'Gestión de la porra'}
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                  Corrige los resultados oficiales partido a partido y gestiona
                  los datos de la porra.
                </p>
              </div>

              <button
                type="button"
                onClick={() => navegar('admin', 'resultados')}
                className="w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-extrabold uppercase tracking-wide bg-orange-600 hover:bg-orange-500 text-white transition cursor-pointer flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Corregir resultados</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => navegar('admin', 'usuarios')}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-[#0f1319] hover:bg-[#191f28] border border-white/10 text-zinc-200 transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Users className="w-4 h-4 text-orange-400 shrink-0" />
                  <span>
                    Solicitudes y plazo ({solicitudesPendientesCount})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => navegar('admin', 'plantilla')}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-[#0f1319] hover:bg-[#191f28] border border-white/10 text-zinc-200 transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <SlidersHorizontal className="w-4 h-4 text-orange-400 shrink-0" />
                  <span>Equipos y goleadores</span>
                </button>
              </div>
            </section>

            <section className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl p-4 bg-[#14181f] border border-white/10 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Participantes
                </p>
                <p className="text-2xl font-extrabold text-white">
                  {participantesAprobados.length}
                </p>
                <p className="text-xs text-orange-300 font-medium">
                  {solicitudesPendientesCount} pendientes
                </p>
              </div>

              <div className="rounded-2xl p-4 bg-[#14181f] border border-white/10 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Fichas enviadas
                </p>
                <p className="text-2xl font-extrabold text-white">
                  {fichasEnviadasCount}{' '}
                  <span className="text-sm font-semibold text-zinc-400">
                    / {participantesAprobados.length}
                  </span>
                </p>
              </div>
            </section>

            <section className="rounded-2xl p-4 sm:p-5 bg-[#14181f] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-orange-300">
                  Reparto porcentual (5 primeros puestos)
                </p>
                <span className="text-[11px] text-zinc-400">
                  Total: {formatearPct(sumaPorcentajes)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                {porcentajesLista.map((item) => (
                  <div
                    key={item.puesto}
                    className="p-2.5 rounded-xl bg-[#0f1319] border border-white/10 flex items-center justify-between"
                  >
                    <span className="text-zinc-300 font-medium">
                      {item.etiqueta}
                    </span>
                    <span className="font-extrabold text-orange-400">
                      {formatearPct(item.porcentaje)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {seccion === 'partidos' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-[#14181f] border border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-bold">
                  Partidos de Primera Fase — Jornada {jornadaActiva}
                </h2>
                <p className="text-xs text-zinc-400">
                  Marcador exacto: +{PUNTOS_POR_DEFECTO.partidoExacto} pts ·
                  Signo independiente (1/X/2): +{PUNTOS_POR_DEFECTO.partidoSigno}{' '}
                  pts · Ambos = 7 pts
                </p>
              </div>

              <div className="flex items-center gap-1 bg-[#0f1319] p-1 rounded-xl border border-white/10">
                {([1, 2, 3] as const).map((j) => {
                  const activa = jornadaActiva === j
                  return (
                    <button
                      key={j}
                      type="button"
                      onClick={() => setJornadaActiva(j)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: activa ? '#ea580c' : 'transparent',
                        color: activa ? '#ffffff' : '#d4d4d8',
                      }}
                    >
                      J{j} ({partidosPorJornada[j].length})
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {partidosPorJornada[jornadaActiva].map((partido) => {
                const pron = fichaForm.partidos[partido.id]
                return (
                  <div
                    key={partido.id}
                    className="p-3 rounded-xl bg-[#0f1319] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] text-zinc-400 truncate">
                        #{partido.orden} · {partido.fecha}
                        {partido.hora ? ` · ${partido.hora}` : ''} · G.
                        {partido.grupo}
                      </p>
                      <p className="font-bold text-xs sm:text-sm truncate mt-0.5">
                        {partido.local} vs {partido.visitante}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        disabled={!puedeEditarFicha}
                        aria-label={`Pronóstico ${partido.local}`}
                        value={pron?.golesLocal ?? ''}
                        onChange={(e) =>
                          actualizarPronosticoPartidoForm(
                            partido.id,
                            'local',
                            e.target.value
                          )
                        }
                        className="w-10 px-1 py-1 rounded border text-center font-bold bg-[#14181f] border-white/15 disabled:opacity-50"
                      />
                      <span className="text-zinc-500">-</span>
                      <input
                        type="number"
                        min={0}
                        disabled={!puedeEditarFicha}
                        aria-label={`Pronóstico ${partido.visitante}`}
                        value={pron?.golesVisitante ?? ''}
                        onChange={(e) =>
                          actualizarPronosticoPartidoForm(
                            partido.id,
                            'visitante',
                            e.target.value
                          )
                        }
                        className="w-10 px-1 py-1 rounded border text-center font-bold bg-[#14181f] border-white/15 disabled:opacity-50"
                      />
                      <select
                        disabled={!puedeEditarFicha}
                        aria-label={`Signo ${partido.local} vs ${partido.visitante}`}
                        value={pron?.signo ?? ''}
                        onChange={(e) =>
                          actualizarSignoPartidoForm(
                            partido.id,
                            e.target.value as Signo
                          )
                        }
                        className="w-11 px-1 py-1 rounded border text-center font-extrabold text-orange-400 bg-[#14181f] border-white/15 disabled:opacity-50"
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

        {seccion === 'grupos' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-[#14181f] border border-white/10 space-y-4">
            <div>
              <h2 className="text-lg sm:text-xl font-bold">
                Clasificación de Grupos (1º a 4º)
              </h2>
              <p className="text-xs text-zinc-400">
                1 acierto: {PUNTOS_POR_DEFECTO.grupo1Acierto} pts · 2 aciertos:{' '}
                {PUNTOS_POR_DEFECTO.grupo2Aciertos} pts · 4 aciertos:{' '}
                {PUNTOS_POR_DEFECTO.grupo4Aciertos} pts.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {letrasGrupos.map((letra) => {
                const orden = fichaForm.grupos[letra] ?? ['', '', '', '']
                return (
                  <div
                    key={letra}
                    className="p-3.5 rounded-xl bg-[#0f1319] border border-white/10 space-y-2"
                  >
                    <p className="font-bold text-sm text-orange-300">
                      Grupo {letra}
                    </p>
                    {[0, 1, 2, 3].map((pos) => (
                      <div key={pos} className="flex items-center gap-2">
                        <span className="w-5 font-semibold text-zinc-400">
                          {pos + 1}º
                        </span>
                        <select
                          disabled={!puedeEditarFicha}
                          value={orden[pos] ?? ''}
                          onChange={(e) =>
                            actualizarPosicionGrupo(letra, pos, e.target.value)
                          }
                          className="flex-1 px-2.5 py-1.5 rounded-lg border bg-[#14181f] border-white/10 disabled:opacity-50"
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
                )
              })}
            </div>
          </section>
        )}

        {seccion === 'eliminatorias' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-[#14181f] border border-white/10 space-y-5">
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-400" />
              <div>
                <h2 className="text-lg sm:text-xl font-bold">
                  Cuadro de Eliminatorias y Podio
                </h2>
                <p className="text-xs text-zinc-400">
                  Selecciona las selecciones clasificadas en cada ronda hasta
                  Subcampeón y Campeón.
                </p>
              </div>
            </div>

            {configTorneo.numSelecciones > 24 && (
              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-2.5 text-xs">
                <h3 className="font-bold text-sm text-orange-300">
                  Dieciseisavos de Final (32 plazas ·{' '}
                  {PUNTOS_POR_DEFECTO.dieciseisavos} pts x acierto)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {fichaForm.eliminatorias.dieciseisavos.map((val, idx) => (
                    <select
                      key={`16avos_${idx}`}
                      disabled={!puedeEditarFicha}
                      value={val}
                      onChange={(e) =>
                        actualizarListaEliminatoria(
                          'dieciseisavos',
                          idx,
                          e.target.value
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border bg-[#14181f] border-white/10 disabled:opacity-50"
                    >
                      <option value="">Plaza {idx + 1}...</option>
                      {seleccionesTorneo.map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  ))}
                </div>
              </div>
            )}

            <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-2.5 text-xs">
              <h3 className="font-bold text-sm text-orange-300">
                Octavos de Final (16 plazas · {PUNTOS_POR_DEFECTO.octavos} pts x
                acierto)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {fichaForm.eliminatorias.octavos.map((val, idx) => (
                  <select
                    key={`8vos_${idx}`}
                    disabled={!puedeEditarFicha}
                    value={val}
                    onChange={(e) =>
                      actualizarListaEliminatoria('octavos', idx, e.target.value)
                    }
                    className="px-2.5 py-1.5 rounded-lg border bg-[#14181f] border-white/10 disabled:opacity-50"
                  >
                    <option value="">Octavos {idx + 1}...</option>
                    {seleccionesTorneo.map((sel) => (
                      <option key={sel} value={sel}>
                        {sel}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-2.5">
                <h3 className="font-bold text-sm text-orange-300">
                  Cuartos de Final (8 plazas · {PUNTOS_POR_DEFECTO.cuartos} pts
                  x acierto)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {fichaForm.eliminatorias.cuartos.map((val, idx) => (
                    <select
                      key={`4tos_${idx}`}
                      disabled={!puedeEditarFicha}
                      value={val}
                      onChange={(e) =>
                        actualizarListaEliminatoria(
                          'cuartos',
                          idx,
                          e.target.value
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border bg-[#14181f] border-white/10 disabled:opacity-50"
                    >
                      <option value="">Cuartos {idx + 1}...</option>
                      {seleccionesTorneo.map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-2.5">
                <h3 className="font-bold text-sm text-orange-300">
                  Semifinales (4 plazas · {PUNTOS_POR_DEFECTO.semifinales} pts x
                  acierto)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {fichaForm.eliminatorias.semifinales.map((val, idx) => (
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
                      className="px-2.5 py-1.5 rounded-lg border bg-[#14181f] border-white/10 disabled:opacity-50"
                    >
                      <option value="">Semifinal {idx + 1}...</option>
                      {seleccionesTorneo.map((sel) => (
                        <option key={sel} value={sel}>
                          {sel}
                        </option>
                      ))}
                    </select>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-1.5">
                <label className="block font-semibold text-zinc-300">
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
                  className="w-full px-3 py-2 rounded-xl border bg-[#14181f] border-white/10 disabled:opacity-50"
                >
                  <option value="">Selecciona...</option>
                  {seleccionesTorneo.map((sel) => (
                    <option key={sel} value={sel}>
                      {sel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-1.5">
                <label className="block font-semibold text-zinc-300">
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
                  className="w-full px-3 py-2 rounded-xl border bg-[#14181f] border-white/10 disabled:opacity-50"
                >
                  <option value="">Selecciona...</option>
                  {seleccionesTorneo.map((sel) => (
                    <option key={sel} value={sel}>
                      {sel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-1.5">
                <label className="block font-semibold text-zinc-300">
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
                  className="w-full px-3 py-2 rounded-xl border bg-[#14181f] border-white/10 disabled:opacity-50"
                >
                  <option value="">Selecciona...</option>
                  {seleccionesTorneo.map((sel) => (
                    <option key={sel} value={sel}>
                      {sel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-1.5">
                <label className="block font-semibold text-zinc-300">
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
                  className="w-full px-3 py-2 rounded-xl border bg-[#14181f] border-white/10 disabled:opacity-50"
                >
                  <option value="">Selecciona...</option>
                  {seleccionesTorneo.map((sel) => (
                    <option key={sel} value={sel}>
                      {sel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-[#0f1319] border border-orange-500/30 space-y-1.5">
                <label
                  htmlFor="campeon-sec"
                  className="block font-bold text-orange-300"
                >
                  CAMPEÓN (+{PUNTOS_POR_DEFECTO.campeon} pts)
                </label>
                <select
                  id="campeon-sec"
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
                  className="w-full px-3 py-2 rounded-xl border text-sm bg-[#14181f] border-white/10 disabled:opacity-50"
                >
                  <option value="">Selecciona campeón...</option>
                  {seleccionesTorneo.map((sel) => (
                    <option key={sel} value={sel}>
                      {sel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-1.5">
                <label
                  htmlFor="subcampeon-sec"
                  className="block font-bold text-zinc-200"
                >
                  SUBCAMPEÓN (+{PUNTOS_POR_DEFECTO.subcampeon} pts)
                </label>
                <select
                  id="subcampeon-sec"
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
                  className="w-full px-3 py-2 rounded-xl border text-sm bg-[#14181f] border-white/10 disabled:opacity-50"
                >
                  <option value="">Selecciona subcampeón...</option>
                  {seleccionesTorneo.map((sel) => (
                    <option key={sel} value={sel}>
                      {sel}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        )}

        {seccion === 'equipos' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-[#14181f] border border-white/10 space-y-4">
            <div>
              <h2 className="text-lg sm:text-xl font-bold">
                Equipos — Goles a favor (GF) y en contra (GC)
              </h2>
              <p className="text-xs text-zinc-400">
                {PUNTOS_POR_DEFECTO.golesEquipo} pts por acierto en GF / GC de
                cada selección.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {seleccionesTorneo.map((sel) => {
                const g = fichaForm.golesSelecciones[sel] ?? { gf: '', gc: '' }
                return (
                  <div
                    key={sel}
                    className="p-3 rounded-xl bg-[#0f1319] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold truncate">{sel}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-zinc-400">GF</span>
                      <input
                        type="number"
                        min={0}
                        disabled={!puedeEditarFicha}
                        aria-label={`${sel} GF`}
                        value={g.gf}
                        onChange={(e) =>
                          actualizarGolesSeleccionForm(
                            sel,
                            'gf',
                            e.target.value
                          )
                        }
                        className="w-12 px-1.5 py-1 rounded border text-center bg-[#14181f] border-white/10 disabled:opacity-50"
                      />
                      <span className="text-[11px] text-zinc-400">GC</span>
                      <input
                        type="number"
                        min={0}
                        disabled={!puedeEditarFicha}
                        aria-label={`${sel} GC`}
                        value={g.gc}
                        onChange={(e) =>
                          actualizarGolesSeleccionForm(
                            sel,
                            'gc',
                            e.target.value
                          )
                        }
                        className="w-12 px-1.5 py-1 rounded border text-center bg-[#14181f] border-white/10 disabled:opacity-50"
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {seccion === 'extras' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-[#14181f] border border-white/10 space-y-5">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-orange-400" />
              <h2 className="text-lg sm:text-xl font-bold">
                Goleadores y Premios Extras
              </h2>
            </div>

            <div className="space-y-2.5 text-xs">
              <h3 className="font-bold text-sm text-zinc-200">
                Goleadores ({PUNTOS_POR_DEFECTO.goleador} pts x acierto)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {goleadoresTorneo.map((jug, idx) => (
                  <div
                    key={`${jug}_${idx}`}
                    className="p-3 rounded-xl bg-[#0f1319] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <span className="font-medium truncate">{jug}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={0}
                        disabled={!puedeEditarFicha}
                        aria-label={`Goles ${jug}`}
                        value={fichaForm.goleadores[jug] ?? ''}
                        onChange={(e) =>
                          actualizarGolesJugadorForm(jug, e.target.value)
                        }
                        className="w-12 px-1.5 py-1 rounded border text-center bg-[#14181f] border-white/10 disabled:opacity-50"
                      />
                      <span className="text-[11px] text-zinc-400">goles</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 text-xs">
              <h3 className="font-bold text-sm text-zinc-200">
                Extras ({PUNTOS_POR_DEFECTO.extrasEquipo} pts x acierto) y
                Premios Individuales ({PUNTOS_POR_DEFECTO.premioIndividual} pts)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                    className="p-3 rounded-xl bg-[#0f1319] border border-white/10"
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
                      className="w-full px-3 py-2 rounded-lg border bg-[#14181f] border-white/10 disabled:opacity-50"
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {(
                  [
                    ['balonOro', 'Balón de Oro (15 pts)'],
                    ['botaOro', 'Bota de Oro (15 pts)'],
                    ['guanteOro', 'Guante de Oro (15 pts)'],
                  ] as const
                ).map(([campo, etiqueta]) => (
                  <div
                    key={campo}
                    className="p-3 rounded-xl bg-[#0f1319] border border-white/10"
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
                      className="w-full px-3 py-2 rounded-lg border bg-[#14181f] border-white/10 disabled:opacity-50"
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {seccion === 'clasificacion' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-[#14181f] border border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg sm:text-xl font-bold">
                  Clasificación General y Desglose
                </h2>
                <p className="text-xs text-zinc-400">
                  Bonus: +{PUNTOS_POR_DEFECTO.bonusMasResultados} pts más
                  resultados exactos · +{PUNTOS_POR_DEFECTO.bonusMasSignos} pts
                  más signos acertados.
                </p>
              </div>
              <span className="text-xs text-zinc-400">
                {rankingOrdenado.length} participantes · Reparto 5 primeros
              </span>
            </div>

            {rankingOrdenado.length === 0 ? (
              <p className="text-sm text-zinc-400">
                Todavía no hay participantes activos en la clasificación.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-[#0f1319] text-zinc-300">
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
                      <th className="py-3 px-3 text-right">Reparto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankingOrdenado.map((fila, index) => {
                      const d = fila.desglose
                      const bonusTotal = d.bonusResultados + d.bonusSignos
                      const premioPuesto = porcentajesLista[index]
                      return (
                        <tr
                          key={fila.id}
                          className="border-t border-white/10"
                        >
                          <td className="py-3 px-3 font-bold">#{index + 1}</td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {plazoCerrado ? (
                              <button
                                onClick={() => {
                                  setJugadorSeleccionadoId(fila.id)
                                  navegar('participantes')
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
                          <td className="py-3 px-3 text-right font-bold text-emerald-300 whitespace-nowrap">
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

        {seccion === 'participantes' && (
          <section className="rounded-2xl p-4 sm:p-6 bg-[#14181f] border border-white/10 space-y-5">
            <div>
              <h2 className="text-lg sm:text-xl font-bold">
                Participantes y Hoja de Pronósticos
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400">
                {plazoCerrado
                  ? 'Plazo cerrado: consulta la ficha completa de cada jugador y la tabla diaria.'
                  : 'Plazo abierto: las fichas permanecen ocultas hasta que se cierre el plazo.'}
              </p>
            </div>

            {!plazoCerrado ? (
              <div className="rounded-xl p-5 bg-[#0f1319] border border-white/10 space-y-3">
                <div className="flex items-center gap-2 font-semibold text-sm text-orange-300">
                  <Lock className="w-4 h-4" />
                  <span>
                    Pronósticos bloqueados mientras el plazo está abierto
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  Participantes activos ({fichasEnviadasCount}/
                  {participantesAprobados.length} enviados):
                </p>
                {participantesAprobados.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    Aún no hay participantes activos.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {participantesAprobados.map((p) => (
                      <span
                        key={p.id}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#14181f] border border-white/10"
                      >
                        {p.nombre} · {p.enviado ? 'Enviado' : 'Pendiente'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : participantesAprobados.length === 0 ? (
              <p className="text-sm text-zinc-400">
                No hay fichas de participantes activos para mostrar.
              </p>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label
                    htmlFor="selector-jugador-sec"
                    className="text-xs font-semibold text-zinc-300"
                  >
                    Seleccionar hoja de jugador:
                  </label>
                  <select
                    id="selector-jugador-sec"
                    value={jugadorActivo?.id ?? ''}
                    onChange={(e) => setJugadorSeleccionadoId(e.target.value)}
                    className="px-3 py-2 rounded-xl border text-sm font-medium bg-[#0f1319] border-white/10"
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
                    <div className="rounded-xl p-4 bg-[#0f1319] border border-white/10 space-y-3">
                      <h3 className="font-bold text-sm text-orange-300">
                        Hoja de {jugadorActivo.nombre} — Partidos (J1 · J2 · J3)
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
                              className="p-2.5 rounded-lg bg-[#14181f] border border-white/10 flex items-center justify-between gap-2"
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

                    <div className="rounded-xl p-4 bg-[#0f1319] border border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div>
                        <p className="text-zinc-400">Campeón (50 pts)</p>
                        <p className="font-bold text-sm text-orange-300 mt-0.5">
                          {jugadorActivo.pronostico.eliminatorias.campeon || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-400">Subcampeón (30 pts)</p>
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
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                      <Calendar className="w-4 h-4 text-orange-400" />
                      <span>Tabla diaria:</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {fechasDisponibles.map((fecha) => {
                        const activa = fecha === fechaTablaDiaria
                        return (
                          <button
                            key={fecha}
                            onClick={() => setFechaTablaDiaria(fecha)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                            style={{
                              backgroundColor: activa ? '#ea580c' : '#0f1319',
                              borderColor: activa
                                ? '#f97316'
                                : 'rgba(255, 255, 255, 0.1)',
                              color: '#ffffff',
                            }}
                          >
                            {fecha}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full text-xs text-center border-collapse">
                      <thead className="bg-[#0f1319]">
                        <tr>
                          <th
                            rowSpan={2}
                            className="py-2.5 px-3 text-left sticky left-0 z-10 bg-[#0f1319] border-r border-white/10"
                          >
                            Jugador
                          </th>
                          {partidosDelDia.map((partido) => (
                            <th
                              key={partido.id}
                              colSpan={2}
                              className="py-2 px-2 border-r border-white/10 font-semibold"
                            >
                              {partido.local} - {partido.visitante}
                            </th>
                          ))}
                        </tr>
                        <tr className="border-t border-white/10">
                          {partidosDelDia.map((partido) => (
                            <th
                              key={`${partido.id}-sub`}
                              colSpan={2}
                              className="py-1.5 px-2 border-r border-white/10 text-[11px] font-medium text-zinc-400"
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
                          <tr key={p.id} className="border-t border-white/10">
                            <td className="py-2.5 px-3 text-left font-semibold sticky left-0 z-10 bg-[#14181f] border-r border-white/10 whitespace-nowrap">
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
                                  className="py-2.5 px-2 border-r border-white/10 whitespace-nowrap"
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
              </div>
            )}
          </section>
        )}

        {seccion === 'admin' && esAdmin && (
          <section className="rounded-2xl p-4 sm:p-6 bg-[#14181f] border border-white/10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-bold">
                Panel de administración
              </h2>
              <button
                onClick={cerrarSesionAdmin}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f1319] border border-white/10 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Salir de Admin</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 bg-[#0f1319] p-1.5 rounded-xl border border-white/10">
              {(
                [
                  ['resultados', 'Corregir Resultados'],
                  ['usuarios', 'Usuarios y Plazo'],
                  ['plantilla', 'Equipos y Goleadores'],
                  ['torneo', 'Torneo y Porcentajes'],
                ] as const
              ).map(([id, etiqueta]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTabPanelAdmin(id)}
                  className="px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      tabPanelAdmin === id ? '#ea580c' : 'transparent',
                    color: tabPanelAdmin === id ? '#ffffff' : '#d4d4d8',
                  }}
                >
                  {etiqueta}
                </button>
              ))}
            </div>

            {tabPanelAdmin === 'usuarios' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-3">
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <UserCheck className="w-4 h-4 text-orange-400" />
                    <span>
                      Solicitudes y participantes ({participantesAprobados.length}{' '}
                      activos / {participantes.length} total)
                    </span>
                  </div>

                  {participantes.length === 0 ? (
                    <p className="text-xs text-zinc-400">
                      Aún no hay ninguna solicitud de acceso.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {participantes.map((p) => (
                        <div
                          key={p.id}
                          className="p-3 rounded-xl bg-[#14181f] border border-white/10 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5">
                            <p className="font-bold text-sm">{p.nombre}</p>
                            {!p.aprobado ? (
                              <p className="text-[11px] text-amber-300 font-medium">
                                Pendiente de aceptar solicitud
                              </p>
                            ) : !p.activado ? (
                              <p className="text-[11px] text-orange-300 font-semibold">
                                Aceptado · Código de activación:{' '}
                                <span className="font-mono text-sm text-white bg-black/40 px-2 py-0.5 rounded">
                                  {p.codigoActivacion}
                                </span>
                              </p>
                            ) : (
                              <p className="text-[11px] text-emerald-400 font-medium">
                                Cuenta activa
                                {p.codigoRecuperacion
                                  ? ` · Código recuperación: ${p.codigoRecuperacion}`
                                  : ''}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {!p.aprobado && (
                              <button
                                type="button"
                                onClick={() => aceptarSolicitudAdmin(p.id)}
                                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer"
                              >
                                Aceptar y generar código
                              </button>
                            )}

                            {p.aprobado &&
                              !p.activado &&
                              p.codigoActivacion && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    copiarCodigo(p.id, p.codigoActivacion!)
                                  }
                                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0f1319] border border-orange-500/40 text-orange-300 flex items-center gap-1 cursor-pointer"
                                >
                                  {codigoCopiadoId === p.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Copiado</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copiar código</span>
                                    </>
                                  )}
                                </button>
                              )}

                            {p.activado && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    generarCodigoRecuperacionAdmin(p.id)
                                  }
                                  title="Generar código de recuperación de contraseña"
                                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#0f1319] border border-amber-500/40 text-amber-300 flex items-center gap-1 cursor-pointer"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>Clave</span>
                                </button>
                                {p.codigoRecuperacion && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copiarCodigo(
                                        `${p.id}_rec`,
                                        p.codigoRecuperacion!
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/20 text-amber-200 cursor-pointer"
                                  >
                                    {codigoCopiadoId === `${p.id}_rec`
                                      ? 'Copiado'
                                      : `Copiar ${p.codigoRecuperacion}`}
                                  </button>
                                )}
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => eliminarParticipanteAdmin(p.id)}
                              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[#0f1319] border border-white/10 text-zinc-400 hover:text-red-400 cursor-pointer"
                            >
                              Borrar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#0f1319] border border-white/10">
                  <div className="flex items-start gap-3">
                    {plazoCerrado ? (
                      <Lock className="w-5 h-5 mt-0.5 shrink-0 text-orange-400" />
                    ) : (
                      <Unlock className="w-5 h-5 mt-0.5 shrink-0 text-orange-400" />
                    )}
                    <div>
                      <p className="font-semibold text-sm">
                        Estado del plazo: {plazoCerrado ? 'Cerrado' : 'Abierto'}
                      </p>
                      <p className="text-xs text-zinc-400">
                        Al cerrarlo se bloquea la edición y se desbloquean las
                        hojas en Participantes.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setPlazoCerrado((prev) => !prev)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer shrink-0"
                  >
                    {plazoCerrado ? 'Reabrir plazo' : 'Cerrar plazo'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#0f1319] border border-white/10">
                  <div className="flex items-start gap-3">
                    <Users className="w-5 h-5 mt-0.5 shrink-0 text-orange-400" />
                    <div>
                      <p className="font-semibold text-sm">Reinicio de datos</p>
                      <p className="text-xs text-zinc-400">
                        Vacía participantes/resultados o reinicia toda la
                        plantilla.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={limpiarDatos}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#14181f] border border-white/10 cursor-pointer"
                    >
                      Vaciar pronósticos
                    </button>
                    <button
                      onClick={resetearTodo}
                      className="flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#14181f] border border-white/10 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reiniciar plantilla</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tabPanelAdmin === 'torneo' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-sm">
                      Formato de torneo (Mundial / Eurocopa / Personalizado)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => cambiarModoPreajustado('mundial')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                        style={{
                          backgroundColor:
                            configTorneo.modo === 'mundial'
                              ? '#ea580c'
                              : '#14181f',
                          borderColor: 'rgba(255, 255, 255, 0.1)',
                          color: '#ffffff',
                        }}
                      >
                        Mundial (48 / 12)
                      </button>
                      <button
                        onClick={() => cambiarModoPreajustado('eurocopa')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                        style={{
                          backgroundColor:
                            configTorneo.modo === 'eurocopa'
                              ? '#ea580c'
                              : '#14181f',
                          borderColor: 'rgba(255, 255, 255, 0.1)',
                          color: '#ffffff',
                        }}
                      >
                        Eurocopa (24 / 6)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-medium mb-1 text-zinc-300">
                        Nombre del torneo
                      </label>
                      <input
                        type="text"
                        value={configTorneo.nombreTorneo}
                        onChange={(e) =>
                          setConfigTorneo((prev) => ({
                            ...prev,
                            modo: 'personalizado',
                            nombreTorneo: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border bg-[#14181f] border-white/10"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1 text-zinc-300">
                        Número de equipos
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={64}
                        value={configTorneo.numSelecciones}
                        onChange={(e) =>
                          aplicarConfigTorneo({
                            ...configTorneo,
                            modo: 'personalizado',
                            numSelecciones: Math.max(
                              2,
                              Number(e.target.value) || 2
                            ),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border bg-[#14181f] border-white/10"
                      />
                    </div>
                    <div>
                      <label className="block font-medium mb-1 text-zinc-300">
                        Número de grupos
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={16}
                        value={configTorneo.numGrupos}
                        onChange={(e) =>
                          aplicarConfigTorneo({
                            ...configTorneo,
                            modo: 'personalizado',
                            numGrupos: Math.max(
                              1,
                              Math.min(16, Number(e.target.value) || 1)
                            ),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border bg-[#14181f] border-white/10"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-orange-300">
                        Reparto porcentual (5 primeros puestos)
                      </p>
                      <p className="text-zinc-400">
                        Por defecto: 54% · 25% · 14% · 3,5% · 3,5% (suma{' '}
                        {formatearPct(sumaPorcentajes)}).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setConfigTorneo((prev) => ({
                          ...prev,
                          porcentajesPremios: { ...PORCENTAJES_PREMIOS_DEFECTO },
                        }))
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#14181f] border border-white/10 font-semibold cursor-pointer"
                    >
                      Restaurar 54 / 25 / 14 / 3,5 / 3,5
                    </button>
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
                        className="p-2.5 rounded-xl bg-[#14181f] border border-white/10"
                      >
                        <label className="block text-zinc-400 mb-1">
                          {etiqueta}
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={100}
                          value={configTorneo.porcentajesPremios[clave]}
                          onChange={(e) =>
                            actualizarPorcentajeAdmin(clave, e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 rounded border font-bold bg-[#0f1319] border-white/10"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tabPanelAdmin === 'plantilla' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-3 text-xs">
                  <div>
                    <p className="font-semibold text-sm text-orange-300">
                      Nombres de las selecciones ({seleccionesTorneo.length}{' '}
                      huecos)
                    </p>
                    <p className="text-zinc-400">
                      Escribe cada selección clasificada; se actualizará en toda
                      la plantilla.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
                    {seleccionesTorneo.map((sel, idx) => (
                      <div
                        key={`sel_admin_${idx}`}
                        className="flex items-center gap-1.5"
                      >
                        <span className="w-6 text-[11px] text-zinc-500 shrink-0">
                          #{idx + 1}
                        </span>
                        <input
                          type="text"
                          value={sel}
                          onChange={(e) =>
                            actualizarNombreSeleccionAdmin(idx, e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border bg-[#14181f] border-white/10"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-3 text-xs">
                  <p className="font-semibold text-sm text-orange-300">
                    Lista de 16 goleadores destacados
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {goleadoresTorneo.map((jug, idx) => (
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
                          onChange={(e) =>
                            actualizarNombreGoleadorAdmin(idx, e.target.value)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border bg-[#14181f] border-white/10"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tabPanelAdmin === 'resultados' && (
              <div className="p-4 rounded-xl bg-[#0f1319] border border-white/10 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-orange-300">
                      Corregir resultados oficiales por bloque
                    </p>
                    <p className="text-zinc-400">
                      Introduce marcadores, signos, goles por equipo,
                      goleadores, grupos, eliminatorias o extras.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1 bg-[#14181f] p-1 rounded-xl border border-white/10">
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
                        className="px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                        style={{
                          backgroundColor:
                            tabResultadosAdmin === id
                              ? '#ea580c'
                              : 'transparent',
                          color: '#ffffff',
                        }}
                      >
                        {etiqueta}
                      </button>
                    ))}
                  </div>
                </div>

                {tabResultadosAdmin === 'partidos' && (
                  <div className="space-y-3">
                    <div className="flex gap-1 bg-[#14181f] p-1 rounded-xl border border-white/10 w-fit">
                      {([1, 2, 3] as const).map((j) => (
                        <button
                          key={j}
                          type="button"
                          onClick={() => setJornadaAdmin(j)}
                          className="px-3 py-1 rounded-lg font-semibold cursor-pointer"
                          style={{
                            backgroundColor:
                              jornadaAdmin === j ? '#ea580c' : 'transparent',
                            color: '#ffffff',
                          }}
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
                            className="p-3 rounded-xl bg-[#14181f] border border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center"
                          >
                            <div className="lg:col-span-3 flex items-center gap-1.5">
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
                                placeholder="Día"
                                className="w-20 px-2 py-1 rounded border bg-[#0f1319] border-white/10"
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
                                className="w-16 px-2 py-1 rounded border bg-[#0f1319] border-white/10"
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
                                className="w-14 px-1.5 py-1 rounded border bg-[#0f1319] border-white/10"
                              >
                                {letrasGrupos.map((l) => (
                                  <option key={l} value={l}>
                                    {l}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="lg:col-span-6 flex items-center gap-1.5">
                              <select
                                value={partido.local}
                                onChange={(e) =>
                                  actualizarDatosPartidoAdmin(
                                    partido.id,
                                    'local',
                                    e.target.value
                                  )
                                }
                                className="flex-1 px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                              >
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
                                className="flex-1 px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                              >
                                {seleccionesTorneo.map((sel) => (
                                  <option key={sel} value={sel}>
                                    {sel}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="lg:col-span-3 flex items-center justify-end gap-1.5">
                              <span className="text-[11px] text-zinc-400">
                                Oficial:
                              </span>
                              <input
                                type="number"
                                min={0}
                                aria-label={`Goles ${partido.local}`}
                                value={partido.golesLocal ?? ''}
                                onChange={(e) =>
                                  actualizarResultadoPartido(
                                    partido.id,
                                    'local',
                                    e.target.value
                                  )
                                }
                                className="w-11 px-1.5 py-1 rounded border text-center font-bold bg-[#0f1319] border-white/10"
                              />
                              <span>-</span>
                              <input
                                type="number"
                                min={0}
                                aria-label={`Goles ${partido.visitante}`}
                                value={partido.golesVisitante ?? ''}
                                onChange={(e) =>
                                  actualizarResultadoPartido(
                                    partido.id,
                                    'visitante',
                                    e.target.value
                                  )
                                }
                                className="w-11 px-1.5 py-1 rounded border text-center font-bold bg-[#0f1319] border-white/10"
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {letrasGrupos.map((letra) => {
                      const orden = resultadosOficiales.grupos[letra] ?? [
                        '',
                        '',
                        '',
                        '',
                      ]
                      return (
                        <div
                          key={`of_grupo_${letra}`}
                          className="p-3 rounded-xl bg-[#14181f] border border-white/10 space-y-1.5"
                        >
                          <p className="font-bold text-orange-300">
                            Grupo {letra} (Oficial)
                          </p>
                          {[0, 1, 2, 3].map((pos) => (
                            <div key={pos} className="flex items-center gap-1.5">
                              <span className="w-5 text-zinc-400">
                                {pos + 1}º
                              </span>
                              <select
                                value={orden[pos] ?? ''}
                                onChange={(e) =>
                                  actualizarGrupoOficial(
                                    letra,
                                    pos,
                                    e.target.value
                                  )
                                }
                                className="flex-1 px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                              >
                                <option value="">— Sin definir —</option>
                                {seleccionesTorneo.map((sel) => (
                                  <option key={sel} value={sel}>
                                    {sel}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                )}

                {tabResultadosAdmin === 'eliminatorias' && (
                  <div className="space-y-4">
                    {configTorneo.numSelecciones > 24 && (
                      <div className="p-3 rounded-xl bg-[#14181f] border border-white/10 space-y-2">
                        <p className="font-bold text-orange-300">
                          Dieciseisavos oficiales (32 plazas · 5 pts c/u)
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {resultadosOficiales.eliminatorias.dieciseisavos.map(
                            (val, idx) => (
                              <select
                                key={`of_16_${idx}`}
                                value={val}
                                onChange={(e) =>
                                  actualizarListaEliminatoriaOficial(
                                    'dieciseisavos',
                                    idx,
                                    e.target.value
                                  )
                                }
                                className="px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                              >
                                <option value="">Plaza {idx + 1}...</option>
                                {seleccionesTorneo.map((sel) => (
                                  <option key={sel} value={sel}>
                                    {sel}
                                  </option>
                                ))}
                              </select>
                            )
                          )}
                        </div>
                      </div>
                    )}

                    <div className="p-3 rounded-xl bg-[#14181f] border border-white/10 space-y-2">
                      <p className="font-bold text-orange-300">
                        Octavos oficiales (16 plazas · 8 pts c/u)
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {resultadosOficiales.eliminatorias.octavos.map(
                          (val, idx) => (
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
                              className="px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                            >
                              <option value="">Octavos {idx + 1}...</option>
                              {seleccionesTorneo.map((sel) => (
                                <option key={sel} value={sel}>
                                  {sel}
                                </option>
                              ))}
                            </select>
                          )
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-[#14181f] border border-white/10 space-y-2">
                        <p className="font-bold text-orange-300">
                          Cuartos oficiales (8 plazas · 12 pts c/u)
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {resultadosOficiales.eliminatorias.cuartos.map(
                            (val, idx) => (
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
                                className="px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                              >
                                <option value="">Cuartos {idx + 1}...</option>
                                {seleccionesTorneo.map((sel) => (
                                  <option key={sel} value={sel}>
                                    {sel}
                                  </option>
                                ))}
                              </select>
                            )
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-[#14181f] border border-white/10 space-y-2">
                        <p className="font-bold text-orange-300">
                          Semifinales oficiales (4 plazas · 15 pts c/u)
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {resultadosOficiales.eliminatorias.semifinales.map(
                            (val, idx) => (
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
                                className="px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                              >
                                <option value="">Semifinal {idx + 1}...</option>
                                {seleccionesTorneo.map((sel) => (
                                  <option key={sel} value={sel}>
                                    {sel}
                                  </option>
                                ))}
                              </select>
                            )
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                      <div className="p-2.5 rounded-xl bg-[#14181f] border border-white/10">
                        <label className="block text-zinc-400 mb-1">
                          3º Puesto (20)
                        </label>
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
                          className="w-full px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                        >
                          <option value="">—</option>
                          {seleccionesTorneo.map((sel) => (
                            <option key={sel} value={sel}>
                              {sel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#14181f] border border-white/10">
                        <label className="block text-zinc-400 mb-1">
                          4º Puesto (20)
                        </label>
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
                          className="w-full px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                        >
                          <option value="">—</option>
                          {seleccionesTorneo.map((sel) => (
                            <option key={sel} value={sel}>
                              {sel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#14181f] border border-white/10">
                        <label className="block text-zinc-400 mb-1">
                          Finalista 1 (25)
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
                          className="w-full px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                        >
                          <option value="">—</option>
                          {seleccionesTorneo.map((sel) => (
                            <option key={sel} value={sel}>
                              {sel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#14181f] border border-white/10">
                        <label className="block text-zinc-400 mb-1">
                          Finalista 2 (25)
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
                          className="w-full px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                        >
                          <option value="">—</option>
                          {seleccionesTorneo.map((sel) => (
                            <option key={sel} value={sel}>
                              {sel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#14181f] border border-white/10">
                        <label className="block text-zinc-400 mb-1">
                          Subcampeón (30)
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
                          className="w-full px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                        >
                          <option value="">—</option>
                          {seleccionesTorneo.map((sel) => (
                            <option key={sel} value={sel}>
                              {sel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[#14181f] border border-orange-500/40">
                        <label className="block text-orange-300 font-bold mb-1">
                          Campeón (50)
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
                          className="w-full px-2 py-1 rounded border bg-[#0f1319] border-white/10"
                        >
                          <option value="">—</option>
                          {seleccionesTorneo.map((sel) => (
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-96 overflow-y-auto pr-1">
                    {seleccionesTorneo.map((sel) => {
                      const g = resultadosOficiales.golesSelecciones[sel] ?? {
                        gf: '',
                        gc: '',
                      }
                      return (
                        <div
                          key={`of_gf_${sel}`}
                          className="p-2.5 rounded-xl bg-[#14181f] border border-white/10 flex items-center justify-between gap-2"
                        >
                          <span className="font-semibold truncate">{sel}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-zinc-400">GF</span>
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
                              className="w-12 px-1.5 py-1 rounded border text-center bg-[#0f1319] border-white/10"
                            />
                            <span className="text-zinc-400">GC</span>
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
                              className="w-12 px-1.5 py-1 rounded border text-center bg-[#0f1319] border-white/10"
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}

                {tabResultadosAdmin === 'extras' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {goleadoresTorneo.map((jug, idx) => (
                        <div
                          key={`of_gol_${jug}_${idx}`}
                          className="p-2.5 rounded-xl bg-[#14181f] border border-white/10 flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{jug}</span>
                          <input
                            type="number"
                            min={0}
                            value={resultadosOficiales.goleadores[jug] ?? ''}
                            onChange={(e) =>
                              actualizarGolesJugadorOficial(jug, e.target.value)
                            }
                            className="w-12 px-1.5 py-1 rounded border text-center bg-[#0f1319] border-white/10"
                          />
                        </div>
                      ))}
                    </div>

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
                          key={`of_ext_${campo}`}
                          className="p-2.5 rounded-xl bg-[#14181f] border border-white/10"
                        >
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
                            className="w-full px-2 py-1 rounded border bg-[#0f1319] border-white/10"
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
                          ['balonOro', 'Balón de Oro (15 pts)'],
                          ['botaOro', 'Bota de Oro (15 pts)'],
                          ['guanteOro', 'Guante de Oro (15 pts)'],
                        ] as const
                      ).map(([campo, etiqueta]) => (
                        <div
                          key={`of_prem_${campo}`}
                          className="p-2.5 rounded-xl bg-[#14181f] border border-white/10"
                        >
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
                            placeholder="Ganador oficial..."
                            className="w-full px-2.5 py-1 rounded border bg-[#0f1319] border-white/10"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {puedeEditarFicha && (
        <div className="fixed bottom-16 md:bottom-4 inset-x-0 z-20 px-4 pointer-events-none">
          <div className="max-w-md md:max-w-3xl mx-auto rounded-2xl bg-[#14181f]/95 backdrop-blur border border-orange-500/30 p-3 shadow-2xl flex items-center justify-between gap-3 pointer-events-auto">
            <div className="text-xs min-w-0">
              <p className="font-bold text-white truncate">
                {usuarioActivo?.nombre} ·{' '}
                {usuarioActivo?.enviado
                  ? 'Pronóstico guardado'
                  : 'Borrador listo para guardar'}
              </p>
              <p className="text-zinc-400 truncate">
                Guarda tu plantilla desde cualquier bloque.
              </p>
            </div>
            <button
              type="button"
              onClick={guardarPronosticoCompleto}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer shrink-0"
            >
              Guardar pronóstico completo
            </button>
          </div>
        </div>
      )}

      {mostrarModalAcceso && (
        <div className="fixed inset-0 z-30 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl p-5 bg-[#14181f] border border-white/10 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-orange-400" />
                <div>
                  <h3 className="font-bold text-base leading-tight">
                    {configTorneo.nombreTorneo}
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    {vistaModalAcceso === 'login' &&
                      'Inicia sesión con tu nombre'}
                    {vistaModalAcceso === 'pedir' && 'Solicita acceso a la peña'}
                    {vistaModalAcceso === 'estado' &&
                      'Activa tu cuenta con tu código'}
                    {vistaModalAcceso === 'recuperar' &&
                      'Restablece tu contraseña'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMostrarModalAcceso(false)}
                title="Explorar sin iniciar sesión"
                className="p-1.5 rounded-lg bg-[#0f1319] text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {usuarioActivo && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 text-xs">
                <span>
                  Sesión activa: <strong>{usuarioActivo.nombre}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUsuarioActivoId('')
                    setErrorModalAcceso('')
                    setInfoModalAcceso('Has cerrado sesión.')
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#0f1319] text-zinc-200 font-semibold cursor-pointer"
                >
                  Cerrar sesión
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5 bg-[#0f1319] p-1 rounded-xl border border-white/10 text-xs">
              <button
                type="button"
                onClick={() => {
                  setVistaModalAcceso('login')
                  setErrorModalAcceso('')
                  setInfoModalAcceso('')
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    vistaModalAcceso === 'login' ? '#ea580c' : 'transparent',
                  color: '#ffffff',
                }}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setVistaModalAcceso('pedir')
                  setErrorModalAcceso('')
                  setInfoModalAcceso('')
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    vistaModalAcceso === 'pedir' ? '#ea580c' : 'transparent',
                  color: '#ffffff',
                }}
              >
                Pedir acceso
              </button>
              {solicitudActual && (
                <button
                  type="button"
                  onClick={() => {
                    setVistaModalAcceso('estado')
                    setErrorModalAcceso('')
                    setInfoModalAcceso('')
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      vistaModalAcceso === 'estado' ? '#ea580c' : 'transparent',
                    color: '#ffffff',
                  }}
                >
                  Estado solicitud
                </button>
              )}
            </div>

            {infoModalAcceso && (
              <p className="text-xs p-2.5 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-200">
                {infoModalAcceso}
              </p>
            )}

            {errorModalAcceso && (
              <p className="text-xs p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300">
                {errorModalAcceso}
              </p>
            )}

            {vistaModalAcceso === 'login' && (
              <form onSubmit={iniciarSesionJugador} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Tu nombre
                  </label>
                  <input
                    type="text"
                    value={nombreLogin}
                    onChange={(e) => setNombreLogin(e.target.value)}
                    placeholder="Tal como te registraste"
                    autoFocus
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Contraseña
                  </label>
                  <input
                    type="password"
                    value={passwordLogin}
                    onChange={(e) => setPasswordLogin(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10 text-white"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setVistaModalAcceso('recuperar')
                      setErrorModalAcceso('')
                      setInfoModalAcceso('')
                    }}
                    className="text-[11px] text-orange-400 hover:underline cursor-pointer"
                  >
                    He olvidado mi contraseña
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer"
                  >
                    Entrar
                  </button>
                </div>
              </form>
            )}

            {vistaModalAcceso === 'pedir' && (
              <form onSubmit={enviarSolicitudAcceso} className="space-y-3 text-xs">
                <p className="text-zinc-400">
                  Escribe tu nombre para solicitar entrar en la porra. Cuando el
                  administrador la acepte, te pasará un código de 6 dígitos
                  para crear tu contraseña.
                </p>
                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Nombre y apellido (o apodo de la peña)
                  </label>
                  <input
                    type="text"
                    value={nombreSolicitud}
                    onChange={(e) => setNombreSolicitud(e.target.value)}
                    placeholder="Ej. Carlos"
                    autoFocus
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10 text-white"
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer"
                  >
                    Pedir acceso
                  </button>
                </div>
              </form>
            )}

            {vistaModalAcceso === 'estado' && solicitudActual && (
              <form
                onSubmit={completarActivacionCuenta}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold mb-1 text-zinc-400">
                    Nombre solicitado (bloqueado)
                  </label>
                  <input
                    type="text"
                    value={solicitudActual.nombre}
                    disabled
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0b0d10] border-white/10 text-zinc-400 cursor-not-allowed"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-[#0f1319] border border-white/10">
                  Estado:{' '}
                  <strong
                    className={
                      solicitudActual.aprobado
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }
                  >
                    {solicitudActual.aprobado
                      ? 'Aceptada · Introduce el código de 6 dígitos'
                      : 'Pendiente de aprobación por el administrador'}
                  </strong>
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Código de activación (6 dígitos)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={codigoActivacionInput}
                    onChange={(e) => setCodigoActivacionInput(e.target.value)}
                    placeholder="000000"
                    className="w-full px-3 py-2 rounded-xl border text-sm tracking-widest font-mono bg-[#0f1319] border-white/10 text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Elige tu contraseña
                  </label>
                  <input
                    type="password"
                    value={passwordNueva}
                    onChange={(e) => setPasswordNueva(e.target.value)}
                    placeholder="Mínimo 4 caracteres"
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10 text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Repite la contraseña
                  </label>
                  <input
                    type="password"
                    value={passwordRepetida}
                    onChange={(e) => setPasswordRepetida(e.target.value)}
                    placeholder="Repite tu contraseña"
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10 text-white"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer"
                  >
                    Completar registro
                  </button>
                </div>
              </form>
            )}

            {vistaModalAcceso === 'recuperar' && (
              <form
                onSubmit={cambiarPasswordConCodigo}
                className="space-y-3 text-xs"
              >
                <p className="text-zinc-400">
                  Pide al administrador un código de recuperación de 6 dígitos
                  para establecer una contraseña nueva sin perder tus
                  pronósticos.
                </p>
                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Tu nombre
                  </label>
                  <input
                    type="text"
                    value={nombreRecuperar}
                    onChange={(e) => setNombreRecuperar(e.target.value)}
                    placeholder="Tal como te registraste"
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Código de recuperación (6 dígitos)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={codigoRecuperarInput}
                    onChange={(e) => setCodigoRecuperarInput(e.target.value)}
                    placeholder="000000"
                    className="w-full px-3 py-2 rounded-xl border text-sm tracking-widest font-mono bg-[#0f1319] border-white/10 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Nueva contraseña
                  </label>
                  <input
                    type="password"
                    value={passwordNueva}
                    onChange={(e) => setPasswordNueva(e.target.value)}
                    placeholder="Mínimo 4 caracteres"
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-zinc-300">
                    Repite la nueva contraseña
                  </label>
                  <input
                    type="password"
                    value={passwordRepetida}
                    onChange={(e) => setPasswordRepetida(e.target.value)}
                    placeholder="Repite la contraseña"
                    className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10 text-white"
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer"
                  >
                    Cambiar contraseña y entrar
                  </button>
                </div>
              </form>
            )}

            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
              <button
                type="button"
                onClick={() => {
                  setMostrarModalAcceso(false)
                  if (esAdmin) {
                    navegar('admin', seccionPendienteAdmin ?? 'resultados')
                  } else {
                    setSeccionPendienteAdmin('resultados')
                    setMostrarLoginAdmin(true)
                    setPinInput('')
                    setPinError(false)
                  }
                }}
                className="flex items-center gap-1 text-zinc-300 hover:text-orange-400 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-orange-400" />
                <span>Soy administrador</span>
              </button>
              <button
                type="button"
                onClick={() => setMostrarModalAcceso(false)}
                className="hover:text-white cursor-pointer"
              >
                Entrar como invitado
              </button>
            </div>
          </div>
        </div>
      )}

      {mostrarLoginAdmin && (
        <div className="fixed inset-0 z-30 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={comprobarPinAdmin}
            className="w-full max-w-sm rounded-2xl p-5 bg-[#14181f] border border-white/10 space-y-4 shadow-xl"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-orange-400" />
              <h3 className="font-bold text-base">Acceso Administrador</h3>
            </div>
            <p className="text-xs text-zinc-400">
              Introduce el PIN de administrador para configurar la plantilla,
              aprobar cuentas, cerrar el plazo o cargar resultados.
            </p>
            <div className="space-y-1">
              <input
                type="password"
                inputMode="numeric"
                placeholder="PIN (por defecto: 2026)"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value)
                  setPinError(false)
                }}
                autoFocus
                className="w-full px-3 py-2 rounded-xl border text-sm bg-[#0f1319] border-white/10"
              />
              {pinError && (
                <p className="text-xs text-red-400 font-medium">
                  PIN incorrecto. Inténtalo de nuevo.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setMostrarLoginAdmin(false)
                  setSeccionPendienteAdmin(null)
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0f1319] border border-white/10 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white cursor-pointer"
              >
                Entrar
              </button>
            </div>
          </form>
        </div>
      )}

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-[#0b0d10]/95 backdrop-blur border-t border-white/10 grid grid-cols-3">
        {(
          [
            ['inicio', 'Inicio', Home],
            ['partidos', 'Pronóstico', ClipboardList],
            ['clasificacion', 'Clasificación', ListOrdered],
          ] as const
        ).map(([id, etiqueta, Icono]) => {
          const activa =
            seccion === id || (id === 'partidos' && esBloquePronostico)
          return (
            <button
              key={id}
              onClick={() => navegar(id)}
              className="py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer"
              style={{
                color: activa ? '#fb923c' : '#a1a1aa',
              }}
            >
              <Icono className="w-4 h-4" />
              <span>{etiqueta}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}

export default App