// Verificacion v1.383 (releases v1.419, v1.420, v1.421, v1.422 y v1.423). Ejecutar: node verifica-v1.383.js
// (v1.419 URGENTE: el servidor ya no une los analisis ni arma reportes con datos (la v1.418 se pasaba de la memoria con IREN Sur y Render
//  la reiniciaba: 502 en todo el portal); manda la plantilla del reporte y el archivo de cada analisis en flujo, y el navegador arma el
//  reporte; el portafolio se trae proyecto por proyecto y se actualiza conforme llegan. v1.420: la pantalla inicial cabe en la ventana
//  (la columna del tablero nunca se ensancha mas que la pagina). v1.421: las CATEGORIAS de los grupos de incidencias (Contractuales,
//  Planimetricas, Diseno, Otros; automaticas por las palabras de "Reglas de clasificacion" y fijadas a mano en la agrupacion, guardadas
//  por descripcion) y "Incidencias sin resolver por categoria" (el grafico acumulado del visor, uno por categoria) antes de la agrupacion.
//  v1.422: el analisis de un proyecto grande (IREN Sur) sobrevive a los reinicios: se escribe por trozos, su respaldo en GitHub va
//  comprimido (cifrado pasaba de los 100 MB que GitHub acepta y nunca llegaba), el portal dice si esta respaldado o si se perdio, y un
//  fallo pasajero del servidor ya no borra el tablero. Token 489.
//  v1.423: la especialidad de la matriz siempre es una especialidad (las viales; un valor que no lo es toma la del documento o
//  la de su portada, leida por partes); cinco categorias con "Criterio constructivo", su porque (palabras o IA, con "Clasificar
//  con IA" del administrador) y un grafico agrandable por categoria. Token 490.)
// --- lo que sigue viene de la v1.382:
//
// Verificacion v1.382 (release v1.418). Ejecutar: node verifica-v1.382.js
// (LA PANTALLA INICIAL DEL PORTAL, REESTRUCTURADA. Erick (26/10/2026): los KPI y barras de las instantaneas se reemplazan por los graficos del
//  tablero del proyecto para TODOS los proyectos a la vez: la barra de seleccion de carpetas (ahora con proyecto y nube), las donas de estado de
//  revision (documentos y flujos), el grafico acumulado de incidencias con sus chips, y todos los de "Flujos de trabajo e incidencias" (donas,
//  RIBA, disciplina, plantillas, tipo, tipo de documento, matriz, creado por / asignado a, detalle). El servidor une los analisis guardados en
//  un reporte (/api/portal/__portafolio/forma-guardada, con cache y "igual"). Los proyectos van por tipologia como tarjetas en esa pantalla (la
//  lista de la izquierda se quita): clic = solo ese proyecto en todo; "Ver graficos de proyecto" abre su tablero de siempre y "<- Portafolio"
//  vuelve. Seleccion MULTIPLE de estados (y demas categorias) en los graficos del tablero. Lista de proyectos de respaldo si Autodesk no
//  responde. CAMBIAN EL SERVIDOR, reporte-forma.js Y EL PORTAL; token 485.)
// --- lo que sigue viene de la v1.381:
//
// Verificacion v1.381 (release v1.417). Ejecutar: node verifica-v1.381.js
// (EL PERMISO VIVO EN LAS LECTURAS LARGAS. IREN Sur: "esperé casi una hora y me apareció un mensaje... no había logrado extraer toda la data". El permiso de
//  Autodesk dura 60 minutos y "Actualizar analisis" seguia con el mismo: pasada la hora, cada carpeta que faltaba daba 401 y el analisis salia INCOMPLETO.
//  Ahora el permiso se renueva solo durante la lectura (tokenVivoSesion con el refresco de la sesion; tokenVivoInformes con la cuenta de los informes),
//  resuelto en apsFetch/apsEnvia (401 -> renovar y repetir una vez); un analisis que lleva mas de 30 minutos no se borra de la lista de trabajos. Y la
//  ACTUALIZACION PROGRAMADA ya no depende de la cuenta de los informes: "Guardar" / "Actualizar ahora" anotan la sesion del administrador y la corrida lee
//  con su cuenta (la ventana dice con cual). Barra del portal sin "Tomar instantanea ahora" ni "Pre portada" (la pre portada no se abre sola).
//  CAMBIAN EL SERVIDOR Y EL PORTAL; token 484.)
// --- lo que sigue viene de la v1.380:
//
// Verificacion v1.380 (release v1.416). Ejecutar: node verifica-v1.380.js
// (LA ACTUALIZACION AUTOMATICA DEL PORTAL. "Informes automaticos" del visor queda sin efecto hasta nuevo aviso (no se toca). En el portal, el boton
//  "Actualizacion automatica" (barra de arriba, administrador): encendida o no, dos horas del dia (hora del Peru), los proyectos a actualizar,
//  "Actualizar ahora los elegidos" y el estado; a cada hora corre "Actualizar analisis" de esos proyectos con la cuenta de los informes (la misma lectura
//  verificada con Forma), sin cruzarse con otra lectura. Y los miembros ya no ven "Tomar instantanea ahora", "Pre portada", "Compartir por enlace" ni
//  "Actualizar" (ni el servidor se lo permite); siguen viendo todos los proyectos. CAMBIAN EL SERVIDOR Y EL PORTAL; token 483.)
// --- lo que sigue viene de la v1.379:
//
// Verificacion v1.379 (release v1.415). Ejecutar: node verifica-v1.379.js
// (UN CLIC EN LA BARRA NUNCA EN SILENCIO. Erick: "Comparar versiones no hace nada" y "Verificar levantamiento" no aparecia en Componentes a usar. Las dos
//  "v1.413" (la de este chat y la de "Visor BIM con IA") usaban el MISMO token de cache 481: al desplegar la segunda, el navegador seguia con el
//  interfaz-nueva.js de la primera (los componentes nuevos no salian). Ahora el token es 482 (todas las paginas) y, si el archivo de un componente no
//  cargo en la pagina (cache vieja, script caido) o su ventana falla al abrir, el clic lo dice (Ctrl+F5 / consola) en vez de no hacer nada.)
// --- lo que sigue viene de la v1.378:
//
// Verificacion v1.378 (release v1.414: la supervision del chat "Visor BIM con IA" + la v1.413 de este chat, unidas). Ejecutar: node verifica-v1.378.js
// (SUPERVISION: las ideas 1, 2 y 4 de Erick (21/10/2026). 1. "VERIFICAR LEVANTAMIENTO" (barra izquierda, "Analisis desde modelos"): las incidencias del archivo abierto
//  con la VERSION en que se creo cada una (createdAtVersion) y su estado de Forma; cada version se compara con la abierta con "Comparar versiones" (el mismo modulo,
//  llamado tal cual) y el elemento de cada incidencia (por su objectId, su identificador o lo que cambio junto a su chincheta) da un veredicto: respondida sin cambio
//  en el modelo (alerta), respondida sin version nueva (alerta), respondida con cambio, abierta con o sin cambio, cerrada con o sin cambio, no verificable; y los
//  "cambios no solicitados" (lo que cambio sin que ninguna incidencia lo pidiera). Solo LEE incidencias; el resultado se guarda (data/levantamiento/<proyecto>.json) y
//  baja en Excel. 2. "SALA DE COORDINACION EN VIVO" (barra de arriba, "Sala en vivo"): quien presenta mueve camara, cortes, aislados, seleccion, filtros y modelos y los
//  demas lo siguen (eventos del servidor, EventSource; lo que se sincroniza es una Vista guardada); puntero; dictado (navegador o Whisper del visor); acuerdos con su
//  vista, captura, responsable y plazo ("Crear incidencia" abre el panel de siempre con el texto puesto); acta .doc (asistencia, acuerdos, resumen con IA, lo dictado)
//  guardada en data/salas/<codigo>.json. Visitantes solo si la sala lo admite, y solo siguen y senalan. 3. "FLUJOS HOSPITALARIOS" (barra izquierda): la red de
//  ambientes y puertas del modelo; rutas (peaton o camilla), matriz de distancias entre UPSS, relaciones exigidas (las guarda el administrador), flujos limpio/sucio
//  y distancia a la salida. Servidor: supervision-servidor.js, montado desde server.js antes del 404 de /api. Token de cache 481 en todas las paginas y en las baterias anteriores, como en cada version.)
// --- lo que sigue viene de la v1.376:
//
// Verificacion v1.376 (release v1.412). Ejecutar: node verifica-v1.376.js
// ("CREADO POR" Y "ASIGNADO A" CON EL NOMBRE DE QUIEN YA NO ESTA EN EL PROYECTO. En Sechura salian codigos (AU3JCFGEMT37YWFL, NASAMX2ASZYW, RH9FPJJX827J; 493835386,
//  493798945): el visor pedia la lista de miembros que la API da por defecto (activos y pendientes). Ahora tambien los RETIRADOS (filter[status]=deleted), que salen
//  "Nombre (eliminado)", y las empresas y funciones que Issues guarda por su numero (API de cuenta, con la cuenta del usuario o el permiso de la aplicacion). Lo que ni
//  asi tiene nombre se dice y el administrador se lo pone en el portal (boton junto al codigo). Y la "Curva de avance de incidencias" (y la "Curva S de diseno") se
//  ve en grande y filtra con un clic en una semana (o mes). CAMBIA EL SERVIDOR.)
// --- lo que sigue viene de la v1.375:
//
// Verificacion v1.375 (release v1.411). Ejecutar: node verifica-v1.375.js
// (QUE CUADRE CON FORMA. Sechura, actualizado a las 11:43: el visor 4.121 abiertas y 5.898 cerradas; Forma 4.114 y 5.917 (Borrador, Pendiente y En revision
//  cuadraban). La lectura de incidencias es de 100 en 100 durante minutos: si mientras tanto se crean o cierran incidencias, la lista se corre (se repiten
//  unas y no se leen otras) y lo cerrado despues de leido queda abierto. Ahora cada incidencia cuenta una vez (por su id) y, al terminar, el visor pregunta a
//  Forma cuantas hay en cada estado: el estado que no cuadra se relee y se corrige incidencia por incidencia, y el portal lo dice ("Verificado con Forma").
//  Boton "Comparar con Forma ahora" (administrador) y tablas "Creado por" y "Asignado a" (persona x estado) en "Flujos de trabajo e incidencias". CAMBIA EL SERVIDOR.)
// --- lo que sigue viene de la v1.374:
//
// Verificacion v1.374 (release v1.410). Ejecutar: node verifica-v1.374.js
// (LAS INCIDENCIAS CON EL ESTADO DE FORMA, UNO A UNO. En Mancora Forma daba 3.691 incidencias "Abierta" y el visor reportaba 3.747 "Abierto": sumaba las 56 en
//  BORRADOR (Erick lo confirmo en Forma). El visor juntaba "draft" con "open", "completed" con "closed" y el resto en "Pendiente", y varios lugares llamaban
//  "abiertas" a todo lo no cerrado. Ahora cada incidencia lleva el estado de Forma (Borrador, Abierto, Pendiente, En curso, En revision, Completada, No aprobada,
//  En disputa, Cerrado) y todo lo que dice "abiertas" es el "Abierta" de Forma: portafolio, informe PDF automatico, informe institucional y tablero; lo que es
//  todo lo no cerrado dice "sin cerrar". Las suprimidas no cuentan. CAMBIA EL SERVIDOR.)
// --- lo que sigue viene de la v1.373:
//
// Verificacion v1.373 (release v1.409). Ejecutar: node verifica-v1.373.js
// (TIPO DE DOCUMENTO Y AGRUPACION DE INCIDENCIAS, DENTRO DE "FLUJOS DE TRABAJO E INCIDENCIAS". Erick vio la pestaña "Relación de incidencias" de la v1.408 con Sechura: la PARTE I le
//  agrada, pero fuera las barras por especialidad "a quien impacta" y "quien la levanta" (es subjetivo indicar desde el portal quien debe levantarla), la matriz solo con las
//  especialidades y su cantidad, y fuera las cajas de pares de especialidades y de razones. La PARTE II pasa a ser una AGRUPACION de incidencias iguales o similares (de 500,
//  100 pueden ser el mismo problema dicho de distintas maneras por distintos especialistas): una tabla DESCRIPCION DE INCIDENCIA | ESPECIALIDAD 1 ... N. Todo va ahora dentro de
//  "Flujos de trabajo e incidencias" (ya no hay pestaña aparte) y es dinamico con todos sus graficos y tablas: tres dimensiones nuevas del tablero ("tipo de documento",
//  "especialidad", "grupo de incidencias") con los mismos filtros. Agrupacion por la descripcion (raices, sinonimos editables, TF-IDF, grupos por promedio de parecido que no
//  encadenan temas) y, en el mismo documento, por el mismo elemento o chinchetas cercanas.)
// --- lo que sigue viene de la v1.372:
//
// Verificacion v1.372 (release v1.408). Ejecutar: node verifica-v1.372.js
// ("RELACION DE INCIDENCIAS": pestaña nueva del reporte del portal (un proyecto -> "Estimacion de avance y estado de documentos" -> "Relación de incidencias").
//  PARTE I: las incidencias segun el TIPO DE DOCUMENTO (Modelos, Planos, Memorias, Informes, Cronograma... reconocido solo por extension, codigos del nombre o de la carpeta y
//  palabras, con REGLAS EDITABLES que el administrador guarda para todos) y, en cada tipo, las ESPECIALIDADES. PARTE II: quien la levanta (titulo "ANIN-...") -> a quien
//  impacta (Disciplina o, si no, el documento) y los GRUPOS de incidencias de personas distintas sobre lo mismo: mismo elemento, chinchetas cercanas o descripcion parecida
//  en la misma zona. El analisis guarda desde ahora el elemento y el punto de cada chincheta. Graficos que filtran con un clic y se agrandan; Excel; enlace compartido en
//  solo lectura.)
// --- lo que sigue viene de la v1.371:
//
// Verificacion v1.371 (release v1.407). Ejecutar: node verifica-v1.371.js
// (EL REEMPLAZO COMO CREADOR en "Traspasar incidencias (reemplazo)". Al traspasar las 252 incidencias de David Berly Cruz Tintaya a ANIN GERENCIA solo salio el aviso: Autodesk no deja cambiar el
//  creador de una incidencia que ya existe. Casilla nueva "Que el reemplazo quede como CREADOR": desde la cuenta de Autodesk del reemplazo se RECREAN a su nombre las ABIERTAS que creo quien se va
//  (con el motor de "Copiar incidencias desde otra nube" y la ruta de "Nueva incidencia"), la original se CIERRA con un comentario que cita la nueva y, si Forma no acepta todo, la original no se toca;
//  repetir no duplica. Ademas, el "Listo: ..." del traspaso ya no lo tapa la relectura de las incidencias.)
// --- lo que sigue viene de la v1.370:
//
// Verificacion v1.370 (release v1.406). Ejecutar: node verifica-v1.370.js
// (LA MEMORIA DEL SERVIDOR. Render cortaba la instancia de 512 MB ("Ran out of memory") despues de los informes automaticos de las 10:30 y 15:30, sin nadie conectado. La medicion con el servidor real, un Autodesk de mentira con una cartera grande y un GitHub de mentira, dentro de un limite de 512 MB como el de Render, lo reprodujo y encontro el paso: la SUBIDA AL RESPALDO de GitHub del analisis del portal de un proyecto grande (portal-forma/<proyecto>.json, decenas de MB), que armaba el cuerpo entero en memoria unas 14 veces el archivo (la lectura como JSON de la v1.403, el cifrado, el sobre como texto, su base64, el JSON de la peticion, la copia de fetch). Ahora los archivos de mas de 2 MB suben POR TROZOS (respaldo-github.js: subeGrande / cuerpoPorTrozos / pidePorTrozos), con el mismo contenido byte a byte y su Content-Length exacto, y la comprobacion del JSON entero se hace en la misma pasada, por trozos. Ademas: los informes anteriores se leen LIVIANOS (sin la lista de incidencias ni el historial de cada proyecto) en la corrida, el portal y la lista, y el delta se calcula con el ultimo informe ENTERO de cada proyecto; la actualizacion automatica del portal ya no relee entero cada analisis guardado (recuerda su proyecto y su nube), lee el anterior solo si lo nuevo salio incompleto y no arma el HTML que nadie mira; las caches del censo y del portafolio se sueltan a los 15 min (la del portafolio no se podaba nunca); el hilo de los indices se retira tras 10 min sin trabajo; y el servidor avisa en su registro, desde 380 MB, cuanta memoria usa y en que esta (/api/diag/memoria para el administrador).)
// --- lo que sigue viene de la v1.369:
//
// Verificacion v1.369 (release v1.405).
// (COMPARAR VERSIONES DE UN MODELO: la version abierta contra cualquier otra de sus versiones de Forma. Componente "Comparar versiones" (barra izquierda de la interfaz nueva, "Analisis desde modelos", aparece solo y encendido) y boton "Comparar con una version anterior..." en "Comparar modelos". La otra version se carga con la carga de siempre SOLO para comparar: no entra en la sesion guardada, ni en las vistas, ni en lo que se lleva a calidad; "Terminar" la quita (quitaModelos, sin preguntar). Cada elemento se reconoce por su identificador de Revit/IFC (externalId; el dbId cambia entre versiones), en un NWD por el Id de Revit del nombre y su archivo de origen, y si no, por geometria (emparejaCajas de Comparar modelos, que ahora puede anotar las parejas). Nuevo (verde), eliminado (rojo, de la version vieja), modificado (ambar: se movio, cambio de tamano por su caja con tolerancia y descontando un desplazamiento comun, o cambio algun parametro: antes -> ahora, sin lo interno, lo oculto, las referencias DbKey ni "Editado por") y sin cambios; cifras y graficos (por categoria y por parametro) que filtran la lista y el modelo y se agrandan; detalle; seleccion en el 3D; Excel (Resumen, Cambios, Parametros). Servidor: /api/versiones (con la sesion de Autodesk de quien pregunta; 403 al visitante). CAMBIA EL SERVIDOR. Mas la cadena v1.368 ... v1.7)
// --- lo que sigue viene de la v1.368:
// 
// (LOS VISITANTES SIN INTERFAZ ANTIGUA, SIN INFORMES AUTOMATICOS Y SIN MODO INMERSIVO; Y AL VOLVER A ENTRAR, EL VISOR SE REABRE EN LA INTERFAZ NUEVA. La interfaz la elegia la direccion (?interfaz=nueva) y sin ese dato se abria la ANTIGUA: a ella llevaban la vuelta del inicio de sesion de Autodesk ("/"), "Volver al visor", "Ver solicitudes" y los marcadores, asi que al volver a entrar el modelo se reabria en la antigua. Ahora el servidor abre la pagina del visor en la NUEVA salvo que se pida la antigua a proposito (?interfaz=antigua, el boton "Interfaz antigua" de Opciones), y al visitante nunca: en Opciones el boton le queda inactivo y cualquier direccion del visor (escrita de cualquier forma) se le abre en la nueva. Modo inmersivo: boton inactivo para el visitante, su pagina del visor sin la etiqueta que lo carga, su codigo vacio si lo pide a mano (no-store) y 403 en lo que lee. Informes automaticos: boton inactivo y ahora apagado a la vista; 403 tambien en sus interferencias programadas; las vistas de un visitante no son tareas de los informes. De paso: la pagina del visor y quien-eres/token no se guardan en el navegador (al volver "Atras" en un equipo compartido salia la del anterior), el administrador que entra tras un visitante deja de serlo, y las rutas escritas de otra forma (/js//app.js, /%61vance.html) ya no saltan la marca de agua ni el veto. CAMBIA EL SERVIDOR. Mas la cadena v1.367 ... v1.7)
// --- lo que sigue viene de la v1.367:
// (PORTAL DE PROYECTOS, "Flujos de trabajo e incidencias": al costado de cada descripcion del cuadro "Descripcion de las incidencias" (cada GRUPO de incidencias con la misma descripcion), un checklist Especialidad / Otra Esp. diseno / BIM, con el total de cada opcion (incidencias y descripciones) y lo que falta clasificar; un clic en un total deja ver solo esas descripciones; el cuadro muestra TODAS las descripciones (antes 200). Se GUARDA EN EL PORTAL para todos (un archivo por proyecto en el disco de datos y su respaldo en GitHub, con quien y cuando), y nada se da por guardado hasta que el servidor confirma lo que releyo de su disco: lo marcado va a una cola (copiada en el navegador), si falla se dice "Sin guardar" y se reintenta, se reenvia al volver y se manda al cerrar la pestana. Respaldo de los cuadros a Excel (Descripciones, Detalle con TODAS las incidencias, Totales) y CSV, y "Restaurar la clasificacion" desde ese archivo. El enlace compartido la ve sin cambiarla. Ademas: al actualizarse el portal (cada 5 min) el tablero ya no pasa por "Cargando el detalle..." ni las listas vuelven al inicio. CAMBIA EL SERVIDOR. Mas la cadena v1.366 ... v1.7)
// --- lo que sigue viene de la v1.366:
// (EL INDICE LIVIANO, el "federado liviano" (paso 2) para La Caleta: la prueba de capacidad mostro que el visor de Autodesk carga los 26 modelos en un minuto y que lo que tumbaba la pestana era el indice de propiedades que el visor arma encima. Con un federado grande (6 modelos, 1,5 GB u 8 M de entradas, o por el ajuste en Memoria) el indice es liviano: solo las propiedades utiles (categoria, familia, tipo, nivel, material, nombres, marcas, sectores, CGM/ANIN), pedidas a Autodesk con propFilter; las demas quedan pendientes, siguen en el desplegable y se leen de la base de Autodesk al elegirlas en un filtro. Anadir/quitar modelos e "Indexar TODO" lo respetan. Solo cliente. Mas la cadena v1.365 ... v1.7)
// --- lo que sigue viene de la v1.365:
// (UN MODELO DAÑADO EN AUTODESK NO BLOQUEA A LOS DEMAS. La prueba de capacidad de La Caleta lo retrato: «...ARQ-E3-010000.rvt», un anfitrion solo de vinculos, carga con 0 piezas y Autodesk no encuentra sus tablas de geometria/materiales (Failed to fetch .../geometry_ptrs.hl); despues de el, a todos los modelos siguientes les deja de llegar la geometria. Sin el, los 26 modelos cargaron en 1 min. Ahora el visor lo detecta al federar (0 piezas + esos errores), lo quita en el acto por "Quitar modelo", avisa (y si los siguientes quedaron sin geometria, pide volver a federar sin el), lo anota en el navegador y pregunta al volver a elegirlo; la prueba de capacidad lo marca «DAÑADO», corta la ronda y ofrece quitarlo de la lista (no se vuelve a agregar con la carpeta). Solo cliente. Mas la cadena v1.364 ... v1.7)
// --- lo que sigue viene de la v1.364:
// (PRUEBA DE CAPACIDAD: UN MODELO ATASCADO YA NO LA FRENA. Con la v1.399 Erick cargo 7 modelos de La Caleta sin caerse (2,12 GB de archivos, 190 MB de geometria) y el 8.o (CIV) dejo de recibir su geometria: la prueba lo espero 15 min. Ahora un modelo que en 2 min no avanza nada (ni el % de Autodesk, ni sus piezas, ni su geometria) se anota "se atasco", se quita (como "Quitar modelo" del visor) y se sigue; con 2 seguidos la ronda para sola; el que carga con 0 piezas (su vista no trae nada) se anota y se quita; «Detener» para en el acto; cada fila dice su formato, como se coloco y a cuanto quedo del primero; la ronda guarda los avisos de la consola de Autodesk; «Probarlo solo» dice si el problema es ese modelo o lo cargado antes; la franja de la C ya no dice ∞ (caja vacia invertida). Solo cliente. Mas la cadena v1.363 ... v1.7)
// --- lo que sigue viene de la v1.363:
// (PRUEBA DE CAPACIDAD, ARREGLO: cada modelo daba "Autodesk no pudo abrir el documento (Error: 400 ())". La prueba lo abria con el urn de la lista de la carpeta (mapaContenidos), codificado DOS veces (Autodesk ya da derivatives.data.id en base64); ahora lo pide como el visor al elegir un archivo (la ruta de su ultima version, /api/projects/:proyecto/items/:id/urn), 4 a la vez, diciendo cuales no se pudieron preparar; la lista guardada por la v1.398 se repara sola. El Autodesk de mentira de las pruebas es ahora como el de verdad (derivatives.data.id en base64, la tip de cada archivo) y el visor de prueba rechaza un urn que no es el de una version. Solo cliente. Mas la cadena v1.362 ... v1.7)
// --- lo que sigue viene de la v1.362:
// (PRUEBA DE CAPACIDAD: antes de construir el "federado liviano" para los ~90 modelos de La Caleta, se MIDE en el PC del administrador hasta cuantos modelos aguanta una pestana. Pagina aparte (capacidad.html), abierta desde "Memoria" (solo administrador) en otra pestana: carga los modelos de uno en uno y anota piezas, geometria, archivos y tiempo; ronda A como hoy (con la base de propiedades), B solo geometria (skipPropertyDb), C un piso (la carga selectiva de Autodesk, filter.spatial_query, con la franja en coordenadas del archivo); si la pestana se cae, al volver dice hasta donde llego. No toca el visor ni su sesion ni su aviso de caida; lo que toma del visor (pickViewable, la matriz modelo->visor, rdsPlanos) se lo da el servidor tal cual (/js/capacidad-comun.js). CAMBIA EL SERVIDOR. Mas la cadena v1.361 ... v1.7)
// --- lo que sigue viene de la v1.361:
// (MUCHOS MODELOS PESADOS: superponer un plano sobre una federacion pesada cerraba la pagina ("Out of Memory"). La lamina del plano superpuesto baja de hasta ~380 MB (lienzo, y otro tanto en la tarjeta grafica) a 4.096 px y 64 MB como mucho, y lo que se reemplaza se SUELTA (lamina de otra pagina u otro plano, parche de nitidez); los trazos van atados a la pagina de ESE PDF (antes otro PDF en la misma pagina heredaba las lineas del anterior). La cache de triangulos de las interferencias con tope (256 MB) y el presupuesto del indice cuenta el indice entero al anadir modelos. CANARIO en el PC: si la pagina muere a mitad de una carga, al volver no se reabre sola y pregunta. Boton "Memoria" (barra de arriba): lo que ocupa cada modelo, el indice, el plano y la cache, y "Cargar solo algunos niveles" (opcion ids del visor de Autodesk, comprobada contando piezas; el mapa de niveles de cada modelo se guarda en el equipo para pasar de un piso a otro). CAMBIA EL SERVIDOR (server.js: el peso de cada archivo). Mas la cadena v1.360 ... v1.7)
// --- lo que sigue viene de la v1.360:
// (ROOM DATA SHEET de La Caleta: sin areas validadas todavia (DIRESA sin oficio), la fila "Validada" de cada ficha pasa a "Área propuesta" con el area de la propuesta de PMA enviada a DIRESA (el PMA ANTEPROYECTO), con su unidad si la NTS 119 la mide junto a sus anexos; Sechura y Mancora siguen con "Validada". Solo cliente. Mas la cadena v1.359 ... v1.7)
// --- lo que sigue viene de la v1.359:
// ("¿Por que me aparece ese mensaje?": el ALMACEN del navegador lleno al federar. El servidor guarda hasta 40 MB de ajustes por usuario y el navegador unos 5: al entrar se copiaba todo y, si no cabia, la copia se cortaba a mitad, el visor esperaba 5 s, la compactacion no corria y el almacen quedaba lleno hasta la ultima letra. Ahora lo del servidor se copia hasta un presupuesto (lo que no cabe se lee de la MEMORIA de la sesion y sigue en el servidor), al guardar se hace sitio con lo que el servidor ya tiene igual y a salvo (con una LAPIDA para las otras pestanas), lo sincronizado que aun asi no cabe va al servidor enseguida, y el aviso dice QUE ocupa y abre "Vistas guardadas" con "Liberar espacio". CAMBIA EL SERVIDOR (server.js: GET /api/ajustes dice si su almacen es duradero). Mas la cadena v1.358 ... v1.7)
// --- lo que sigue viene de la v1.358:
// (Las VISTAS guardan los conjuntos -con su regla o sus elementos por nombre de modelo-, las interferencias -A, B, tolerancia y su lista, en compacto-, los modulos, las lineas de tiempo y los cortes, y otro usuario las abre por su enlace; el ALMACEN del navegador se compacta al entrar (fuera las corridas del calculo integral), AVISA si se llena y el panel de vistas dice cuanto ocupa; el "⚡" lleva sus elementos de verdad. HOSPITAL LA CALETA (III-1) en el Auditor PMA: la NTS 119 (836 ambientes) y la propuesta enviada a DIRESA (aun sin aceptar), atadas al modelo por el SHYD1_CODIGO AMBIENTE, con sus unidades (el ambiente con su medio bano, su esclusa...), generadas por herramientas/pma-caleta/genera.py. CAMBIA EL SERVIDOR (server.js: el resumen de cada vista). Mas la cadena v1.357 ... v1.7)
// --- lo que sigue viene de la v1.357:
// ("Dar acceso a alguien" (y en lote) con la eleccion "Como: Miembro" o "Como: Invitado (visitante)": el invitado es la licencia de visitante de siempre -la de "Solo visitante"-, entra solo por la tarjeta "Visitante"; en el lote, un quinto campo opcional por linea. CAMBIA EL SERVIDOR. Mas la cadena v1.356 ... v1.7)
// --- lo que sigue viene de la v1.356:
// ("Documentos del elemento" (barra izquierda): al seleccionar un elemento del modelo, los documentos de Forma que hablan de el -fichas, memorias, especificaciones, listados-, acotados por su especialidad (la de su categoria o la del codigo de su archivo), leidos una vez con los lectores de la Ficha y guardados en el servidor para todos; resaltado y con su pagina, "Abrir" en esa pagina y "¿Corresponde?" con la IA del visor. CAMBIA EL SERVIDOR. Mas la cadena v1.355 ... v1.7)
// --- lo que sigue viene de la v1.355:
// ("Uso de licencias": quien es cada "Sin identificar": solo, cuando vuelve a entrar o se le registra una licencia; por los MIEMBROS (Autodesk Forma) de los proyectos que abrio -la lista del panel de incidencias, comparando la huella del correo-; por "Probar correos"; o con un nombre puesto a mano, marcado como tal. CAMBIA EL SERVIDOR. Mas la cadena v1.354 ... v1.7)
// --- lo que sigue viene de la v1.354:
// ("Uso de licencias" recupera el USO ANTERIOR a la v1.389: los dias con certeza (y un minimo de horas) desde las huellas que si quedaron guardadas: cada ingreso con licencia (la historia de data-acceso.json en el respaldo de GitHub, version por version) y cada guardado de los ajustes de cada persona; los marca "recuperado" y en otro tono en el grafico. CAMBIA EL SERVIDOR. Mas la cadena v1.353 ... v1.7)
// --- lo que sigue viene de la v1.353:
// (La carga de un modelo de millones de nodos ya no deja la pagina "sin responder": el cierre del indice corre por pasos y el recorrido del arbol por tandas (lo mismo, en turnos); "Uso de licencias" en la portada (administrador): quien entra, que dias y cuantas horas, con el latido del visor, el grafico por dia, las licencias sin uso y el .csv. CAMBIA EL SERVIDOR. Mas la cadena v1.352 ... v1.7)
// --- lo que sigue viene de la v1.352:
// (Modo inmersivo en modelos PESADOS: los choques del personaje solo con lo CERCANO (una cuadricula del modelo, como en los juegos de mundo abierto; el choque lo sigue calculando el visor de Autodesk con su rayIntersect restringido a esos elementos, comprobado contra el metodo de siempre antes de usarlo); el DIAGNOSTICO DE FLUIDEZ ya no se cancela por un cuadro lento (solo si la pestana deja de verse) y mide los choques al caminar; el raton ya no queda atrapado si se sale justo cuando el navegador lo concede. Solo cliente. Mas la cadena v1.351 ... v1.7)
// --- lo que sigue viene de la v1.351:
// (El aviso de la tarjeta grafica ABRE la configuracion de graficos de Windows (ms-settings:display-advancedgraphics) con la ruta del navegador para "Examinar" y "Copiar la ruta"; el .reg queda como "otra forma", avisando que Windows 11 ("Control inteligente de aplicaciones") lo bloquea. Solo cliente. Mas la cadena v1.350 ... v1.7)
// --- lo que sigue viene de la v1.350:
// (La TARJETA GRAFICA del visor: pide la de alto rendimiento (powerPreference), lee con cual dibuja y, si es la integrada, avisa con los pasos y "Configurar con un clic" (un .reg de Windows: Alto rendimiento para Chrome, Edge, Brave y Firefox), confirma "Listo" al volver con la potente; el administrador ve en "Tarjetas graficas" (portada) la tarjeta de cada persona y su ultima prueba de fluidez; y en el modo inmersivo, Pausa > "Diagnostico de fluidez" con una prueba automatica (una vuelta con cada calidad) y su veredicto. CAMBIA EL SERVIDOR. Mas la cadena v1.349 ... v1.7)
// --- lo que sigue viene de la v1.349:
// (Modo inmersivo: el panel de AMBIENTES (B) como Modelos / Planos, con "Transportar al ambiente"; al entrar a cada ambiente el asistente dice si CUMPLE la norma DIRESA (el Auditor PMA: el oficio del proyecto o la NTS 113) y que le falta; "Emplazar mapa con modelo manualmente" (2 puntos, como "Enlazar con 2 puntos"), guardado para el equipo; y el EQUIPAMIENTO y MOBILIARIO del plano vs el del modelo (en su sitio, desplazado, falta, sobra), marcado en el mapa. CAMBIA EL SERVIDOR. Mas la cadena v1.348 ... v1.7)
// --- lo que sigue viene de la v1.348:
// (Modo inmersivo: "Bueno" mas fluido (en movimiento se aligera sin dejar de dibujar todo el modelo; hasta Full HD); la PALETA con 8 opciones (+ Restablecer ultimo oculto, Restablecer todos y Regla con todos los tipos de medicion del visor); MODO AEREO (F) sin atravesar muros ni losas; MODELOS / PLANOS en el recorrido: el asistente pregunta por voz y mensaje, analiza los planos del nivel, recomienda los generales y el plano elegido queda como MINIMAPA (M: en grande), sin abrir la ventana de planos. Solo cliente. Mas la cadena v1.347 ... v1.7)
// --- lo que sigue viene de la v1.347:
// (Modo inmersivo: GRAFICOS Bueno / Regular / Bajo con el Automatico que elige segun el equipo; PALETA al hacer clic sobre un elemento (Ver propiedades con TODOS los parametros, Lanzar incidencia, Ocultar elemento, Transparencia de elemento, Tomar notas); el ASISTENTE acompana el recorrido. Anotar: "Guardar anotacion" (imagen) y "Anotaciones guardadas" con descarga. CAMBIA EL SERVIDOR. Mas la cadena v1.346 ... v1.7)
// --- lo que sigue viene de la v1.346:
// (Modo inmersivo: ya no desaparecen muros ni mobiliario al caminar (dibujo completo, camara solo si cambia); Modelos / Planos: el nivel no colorea el modelo y la especialidad es el penultimo codigo (MD = Equipamiento). Solo cliente. Mas la cadena v1.345 ... v1.7)
// --- lo que sigue viene de la v1.345:
// (Portal de proyectos: sin la pestana "Resumen", "Linea de tiempo Documentos / Flujos" y, en el enlace compartido, "Estimacion de avance" deshabilitada (el servidor ya no le manda el plan, las fechas clave ni la meta). CAMBIA EL SERVIDOR. Mas la cadena v1.344 ... v1.7)
// --- lo que sigue viene de la v1.344:
// (Modelos / Planos reconoce TODOS los planos: el indice de documentos lo recorre el servidor entero (sin el tope de 600 carpetas), un plano por codigo (la copia vigente), sectores con varias letras, nombre de especialidad por sus planos; y el MODO INMERSIVO (recorrer el proyecto como un videojuego). CAMBIA EL SERVIDOR. Mas la cadena v1.343 ... v1.7)
// --- lo que sigue viene de la v1.343:
// (Los ejes (lineas) se ven al filtrarlos; componente "Modelos / Planos": los planos del nivel elegido, por especialidad. Solo cliente. Mas la cadena v1.342 ... v1.7)
// --- lo que sigue viene de la v1.342:
// (Modelos: el servidor SOLO GUARDA el indice que sube el visor; el portal lo arma en el navegador y calcula con las funciones del visor; copia en el navegador y devolucion tras un despliegue. CAMBIA EL SERVIDOR. Mas la cadena v1.341 ... v1.7)
// --- lo que sigue viene de la v1.341:
// (Modelos: "Extraer" abre el modelo DIRECTO en el visor (entrar=1) y vuelve solo; cifras con las reglas del visor; los indices en un hilo aparte. CAMBIA EL SERVIDOR. Mas la cadena v1.340 ... v1.7)
// --- lo que sigue viene de la v1.340:
// (El portal de modelos usa el VISOR: "Extraer" abre el modelo en el visor, que lo indexa como siempre y sube su indice al portal. CAMBIA EL SERVIDOR. Mas la cadena v1.339 ... v1.7)
// --- lo que sigue viene de la v1.339:
// (Modelos: diagnostico del modelo (propiedades crudas de una muestra) para ajustar la clasificacion con datos reales. CAMBIA EL SERVIDOR. Mas la cadena v1.338 ... v1.7)
// --- lo que sigue viene de la v1.338:
// (Modelos: nada en /tmp y sin indice auxiliar sobre la base del modelo (Render: /tmp de 2 GB, 512 MB). CAMBIA EL SERVIDOR. Mas la cadena v1.337 ... v1.7)
// --- lo que sigue viene de la v1.337:
// (Modelos: cifras como el visor (categoria de __category__ con CANON de app.js, partes que heredan), valores al costado, panel minimizable. CAMBIA EL SERVIDOR. Mas la cadena v1.336 ... v1.7)
// --- lo que sigue viene de la v1.336:
// (Modelos: preparado para 3 millones de objetos (arreglos por id, estadisticas en SQLite, API con tandas en vuelo), avisos en el momento, trabajo que ya no existe. CAMBIA EL SERVIDOR. Mas la cadena v1.335 ... v1.7)
// --- lo que sigue viene de la v1.335:
// (Modelos como el visor: base de propiedades primero, indice SQLite por modelo, llenado e inventario del visor, graficos que filtran, Carpetas con descripcion. CAMBIA EL SERVIDOR; Node 22.13+. Mas la cadena v1.334 ... v1.7)
// --- lo que sigue viene de la v1.334:
// (Modelos: conteo de archivos guardado; extraccion que espera a Autodesk y lee la base de propiedades. CAMBIA EL SERVIDOR. Mas la cadena v1.333 ... v1.7)
// --- lo que sigue viene de la v1.333:
// (La lista de carpetas ya no se queda pegada arriba al marcar una casilla. Solo cliente. Mas la cadena v1.332 ... v1.7)
// --- lo que sigue viene de la v1.332:
// (Descripciones sin volver al inicio; elegir desde el detalle; todos los usuarios. Solo cliente. Mas la cadena v1.331 ... v1.7)
// --- lo que sigue viene de la v1.331:
// (Clic en descripcion arreglado; enlaces limitados a proyectos. CAMBIA EL SERVIDOR. Mas la cadena v1.330 ... v1.7)
// --- lo que sigue viene de la v1.330:
// (Extraccion: TODOS los parametros de los elementos (Revit en espanol, claves con tilde). CAMBIA EL SERVIDOR. Mas la cadena v1.329 ... v1.7)
// --- lo que sigue viene de la v1.329:
// (Extraccion: el guardado ya no cae; prueba de punta a punta de la ruta real. CAMBIA EL SERVIDOR. Mas la cadena v1.328 ... v1.7)
// --- lo que sigue viene de la v1.328:
// (Extraccion con la consulta "$in"; analisis al dia tras cada corrida; enlaces reutilizables. CAMBIA EL SERVIDOR. Mas la cadena v1.327 ... v1.7)
// --- lo que sigue viene de la v1.327:
// (Portales solo con inicio de sesion de Autodesk; zona de incidencias reordenada. CAMBIA EL SERVIDOR. Mas la cadena v1.326 ... v1.7)
// --- lo que sigue viene de la v1.326:
// (Modelos: elegir y extraer; el censo conserva la version de Forma de los modelos. CAMBIA EL SERVIDOR. Mas la cadena v1.325 ... v1.7)
// --- lo que sigue viene de la v1.325:
// (Varias carpetas por nivel; pre portada propia; sin reinicio; modelos con el conteo del visor. CAMBIA EL SERVIDOR. Mas la cadena v1.324 ... v1.7)
// --- lo que sigue viene de la v1.324:
// (Modelos DEO - Estudios directo sobre Autodesk Forma con la cuenta de quien entra. CAMBIA EL SERVIDOR. Mas la cadena v1.323 ... v1.7)
// --- lo que sigue viene de la v1.323:
// (Modelos DEO - Estudios: parametros de los modelos BIM sin abrirlos. CAMBIA EL SERVIDOR. Mas la cadena v1.322 ... v1.7)
// --- lo que sigue viene de la v1.322:
// (Proyectos DEO - Estudios; completitud del analisis; carpetas en Flujos e incidencias del visor. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.321 ... v1.7)
// --- lo que sigue viene de la v1.321:
// (Portal: todos los proyectos por tipologia, pre portada, tablas de incidencias, cajetin 4 parejo. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.320 ... v1.7)
// --- lo que sigue viene de la v1.320:
// (Portal: una seleccion para todo, 5 cajetines, KPI junto a las pestanas, clic que filtra todo. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.319 ... v1.7)
// --- lo que sigue viene de la v1.319:
// (Portal: Ir al visor nuevo; seleccion de carpetas tambien en Flujos e incidencias; KPI por seleccion; buscadores. CAMBIA EL SERVIDOR (reporte-forma.js).
//  Mas la cadena v1.318 ... v1.7)
// --- lo que sigue viene de la v1.318:
// (Portal compartido por enlace con vencimiento; simulacion del plan y las fechas clave. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.317 ... v1.7)
// --- lo que sigue viene de la v1.317:
// (Portal: analisis de documentos guardado; solo el administrador lo actualiza; sin Metodo de calculo. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.316 ... v1.7)
// --- lo que sigue viene de la v1.316:
// (Portal: un solo tablero sin iframe, graficos de la instantanea dentro del reporte, ver en grande, panel izquierdo minimizable. Solo cliente.
//  Mas la cadena v1.315 ... v1.7)
// --- lo que sigue viene de la v1.315:
// (Portal: el reporte en vivo dentro del tablero principal, con su ancho y sus colores. Solo cliente.
//  Mas la cadena v1.314 ... v1.7)
// --- lo que sigue viene de la v1.314:
// (Portal con app.js minificado: fuente/app.js; Avance de modelado; paquete de Design Automation. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.313 ... v1.7)
// --- lo que sigue viene de la v1.313:
// (Edicion de parametros desde el visor + complemento de Revit que los aplica. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.312 ... v1.7)
// --- lo que sigue viene de la v1.312:
// (Portal con cuenta de Autodesk; Documentacion en Forma en vivo con el reporte del visor; plan de la Curva S en el servidor.
//  CAMBIA EL SERVIDOR. Mas la cadena v1.311 ... v1.7)
// --- lo que sigue viene de la v1.311:
// (El visitante sin Informes automaticos, sin Documentos de proyecto y sin asistente, en ningun momento. CAMBIA EL SERVIDOR.
//  Mas la cadena v1.310 ... v1.7)
// --- lo que sigue viene de la v1.310:
// (Categoria/Familia/Tipo anclados en lo declarado (La Caleta), el doble indexado, diagnosticos con su nombre,
//  estado de la copia elegido por el usuario, cuenta de los informes que se reactiva sola, sin tokens en los errores.
//  CAMBIA EL SERVIDOR. Mas la cadena v1.309 ... v1.7)

const fs = require('fs');
const cp = require('child_process');
let fallos = 0;
const ok = (c, m) => { if (c) console.log('  OK  ' + m); else { console.log('FALLO ' + m); fallos++; } };

console.log('--- 1. Lo nuevo de la version ---');
{ const s421 = fs.readFileSync('server.js', 'utf8'), r421 = fs.readFileSync('public/js/relacion-incidencias.js', 'utf8'), h421 = fs.readFileSync('public/portal.html', 'utf8');
  ok(s421.includes('function formaDatosApi(req, res) {') && s421.includes('function fgPlantilla(pid, op) {') && !s421.includes('PORT_CACHE') && fs.existsSync('pruebas-v419.js'),
     'v1.419: plantilla + archivo en flujo; el servidor ya no une los analisis; bateria pruebas-v419.js (con lo de la v1.420)');
  ok(h421.includes('main { display:grid; grid-template-columns: minmax(300px, 420px) minmax(0, 1fr);'), 'v1.420: la columna del tablero nunca se ensancha mas que la ventana');
  ok(r421.includes('function riCatHtml(A, inc, F) {') && s421.includes("app.post('/api/portal/:pid/categorias', requirePortal,") && fs.existsSync('pruebas-v421.js'),
     'v1.421: las categorias de los grupos de incidencias y su grafico; bateria pruebas-v421.js');
  const g422 = fs.readFileSync('respaldo-github.js', 'utf8'), p422 = fs.readFileSync('public/js/portal.js', 'utf8');
  ok(s421.includes('function guardaJsonPorTrozos(ruta, datos) {') && s421.includes('function fgRespaldoDe(pid) {') && g422.includes('function leeParaSubirComprimido(rutaLocal, comprobar) {') && g422.includes('function estadoDe(rutaLocal) {') &&
     p422.includes('function poAvisoConexion(texto) {') && p422.includes('function poRespaldoPinta(pid, r) {') && fs.existsSync('pruebas-v422.js'),
     'v1.422: el analisis grande se escribe por trozos y se respalda comprimido; el portal dice si esta respaldado o si se perdio; un fallo pasajero no borra el tablero; bateria pruebas-v422.js');
  ok(r421.includes("const RI_CATS = ['Contractuales', 'Planimétricas', 'Diseño', 'Criterio constructivo', 'Otros'];") && r421.includes('function riEspDePortada(texto, P) {') && s421.includes("app.post('/api/portal/:pid/categorias-ia', requirePortal,") &&
     s421.includes("app.get('/api/portal/:pid/portada-pdf', requirePortal,") && fs.existsSync('pruebas-v423.js'),
     'v1.423: la especialidad real (documento y portada), cinco categorias con su porque (reglas o IA) y un grafico agrandable por categoria; bateria pruebas-v423.js');
  const vg424 = fs.existsSync('public/js/visor-gis.js') ? fs.readFileSync('public/js/visor-gis.js', 'utf8') : '', i424 = fs.readFileSync('public/index.html', 'utf8');
  ok(vg424.includes('W.vgAlterna = vgAlterna;') && fs.existsSync('public/js/gdb.js') && fs.existsSync('public/vendor/geotiff.js') && fs.existsSync('public/vendor/leaflet/leaflet.js') &&
     i424.includes('<script src="js/visor-gis.js?v=548"></script>') && i424.includes('<option value="gis">Coordenadas reales (GIS)</option>') && s421.includes("app.get('/api/gis/raster', requireAuth,") && fs.existsSync('pruebas-v424.js'),
     'v1.424: el Visor GIS (suelo con DEM y ortofotos, geodatabases, ArcGIS Online, mapa 2D enlazado, ficha y corte) y "Coordenadas reales (GIS)"; bateria pruebas-v424.js');
  const mt425 = fs.existsSync('public/js/movimiento-tierras.js') ? fs.readFileSync('public/js/movimiento-tierras.js', 'utf8') : '', gf425 = fs.existsSync('public/js/gis-forma.js') ? fs.readFileSync('public/js/gis-forma.js', 'utf8') : '';
  ok(mt425.includes('W.mtAlterna = mtAlterna;') && gf425.includes('W.gfElige = gfElige;') && fs.existsSync('public/js/landxml.js') && fs.existsSync('public/js/tierras-motor.js') && fs.existsSync('public/vendor/delaunator.min.js') &&
     i424.includes('<script src="js/movimiento-tierras.js?v=548"></script>') && vg424.includes("q('vgAddXml').onclick = elige('landxml', xmlEquipo);") && fs.existsSync('pruebas-v425.js') && fs.existsSync('pruebas-datos/tierras/esperado.json'),
     'v1.425: los botones del Visor GIS eligen directo de Forma (y LandXML / puntos); Movimiento de tierras por progresivas (corte, relleno, excedente, curva masa, materiales); bateria pruebas-v425.js');
  const app426 = fs.readFileSync('public/js/app.js', 'utf8');
  ok(app426.includes('function ambientesSinPiezas(keys) {') && app426.includes('const finales = ambientesSinPiezas(keys);') && i424.includes('<script src="js/app.js?v=548"></script>') && fs.existsSync('pruebas-v426.js'),
     'v1.426: la lista de ambientes (y el Auditor PMA) sin las piezas "Sólido" de un NWC de Revit; bateria pruebas-v426.js');
  const inv427 = fs.existsSync('public/js/inventario.js') ? fs.readFileSync('public/js/inventario.js', 'utf8') : '';
  const rds427 = fs.readFileSync('public/js/rds.js', 'utf8');
  ok(inv427.includes('const INV = W.Inventario = {') && rds427.includes('function rdsVidrio(mi, id) {') && app426.includes("if (window.Inventario && typeof Inventario.pinta === 'function') return Inventario.pinta();") && i424.includes('<script src="js/inventario.js?v=548"></script>') && fs.existsSync('pruebas-v427.js'),
     'v1.427: el Inventario al estilo de Tandem (filtros con Ambientes y Clasificacion, Columnas, Agrupar, todas las filas, Habitaciones, modelos grandes) y Room data sheet con NWC; bateria pruebas-v427.js');
  ok(inv427.includes('function anclaDe(el) {') && inv427.includes('function buscaAncla(host, a) {') && i424.includes('<script src="js/inventario.js?v=548"></script>') && fs.existsSync('pruebas-v428.js'),
     'v1.428: los filtros del Inventario no saltan al marcar y desmarcar (el valor tocado queda bajo el raton); bateria pruebas-v428.js');
  const flu429 = fs.readFileSync('public/js/flujos-hospitalarios.js', 'utf8');
  ok(rds427.includes('function rdsCajaRobusta(cajas, areaM2, u) {') && rds427.includes('function rdsCajaAmbiente(fila) {') && flu429.includes('function suelta(conVista) {') &&
     app426.includes("try { if (typeof flSuelta === 'function') flSuelta(); } catch (e) {}") && i424.includes('<script src="js/rds.js?v=548"></script>') && fs.existsSync('pruebas-v429.js'),
     'v1.429: "Encuadrar" del Room data sheet con los ambientes de NWC que traen piezas absurdas; Flujos hospitalarios no deja su recorrido; bateria pruebas-v429.js');
  ok(app426.includes("if (!h.dataset.diagDelegado) {") && app426.includes("const b = ev && ev.target && ev.target.closest ? ev.target.closest('#btnDiagIndice') : null;") &&
     app426.includes("'      la categoria sale de: ' + origenDe(k, catTodo.get(k))") && i424.includes('<script src="js/app.js?v=548"></script>') && fs.existsSync('pruebas-v430.js'),
     'v1.430: "Diagnóstico del índice" vuelve a responder tras un aviso del panel de filtros, y dice de que propiedad sale cada categoria; bateria pruebas-v430.js');
  ok(app426.includes("|| (c.score === b.score && n === b.n && c.propia && !b.propia))") && app426.includes('function capasModeloEntero(muestras) {') &&
     app426.includes("if (!off && pasoM === 1 && hojasGeo.length < 20 && typeof capasModeloEntero === 'function') off = capasModeloEntero(muestras);") && i424.includes('<script src="js/app.js?v=548"></script>') && fs.existsSync('pruebas-v431.js'),
     'v1.431: los ascensores del NWC de Transporte vertical en "Equipos mecánicos" (empate de "Categoría": la pestana del elemento; modelo chico anclado entero); bateria pruebas-v431.js'); }
{ const s433 = fs.readFileSync('server.js', 'utf8'), p433 = fs.readFileSync('public/js/portal.js', 'utf8');
  ok(s433.includes("const CPA_ARCH = path.join(RAIZ_DATOS, 'portal-cuenta.json');") && s433.includes('function tokenVivoPortal() {') && s433.includes('async function cpaConectaVuelta(req, res) {') &&
     s433.includes("if (req.query && /^cpa-/.test(String(req.query.state || ''))) return cpaConectaVuelta(req, res);") &&
     s433.includes("app.post('/api/portal/actualizacion/conectar', requirePortal,") && s433.includes('const sub = await cpaSube();   // ANTES de usar el permiso nuevo') &&
     fs.readFileSync('respaldo-github.js', 'utf8').includes('async function subeAparte(rutaLocal) {') && s433.includes("app.delete('/api/portal/actualizacion/cuenta', requirePortal,") &&
     s433.includes("if (typeof cpaLee === 'function' && cpaLee()) {") && s433.includes('function paAnotaCorrida() {') && s433.includes('function paAnotaHubs(c, lista) {') &&
     p433.includes('function poAutoCuentaHtml(a) {') && p433.includes('function poAutoAviso(a) {') && fs.existsSync('pruebas-v433.js'),
     'v1.433: la actualizacion automatica del portal con su cuenta propia (sobrevive a despliegues y reinicios, sin el visor ni el portal abiertos), la ultima corrida guardada y la nube de cada proyecto; bateria pruebas-v433.js'); }
{ const c436 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), g436 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(c436.includes('function gpTipoAconex(tipoAconex, asunto, de, conVence) {') && c436.includes("const GP_ACONEX_NO_CONTRACTUAL = new Set(['comunicacion interna', 'respuesta a transmision', 'retroalimentacion', 'transmision', 'transmision de flujo de trabajo']);") &&
     c436.includes('function gpEmparejaRespuestas(respuestas, abiertas) {') && c436.includes('function gpProyectoDeContrato(contrato, lista, D) {') && c436.includes("ctoEcc: /^\\(ecc\\)\\s*contra(to|ct)$|^contra(to|ct)\\s*ecc$/i,") &&
     g436.includes("const GS_TIPOS = ['alerta', 'ec', 'cotSol', 'cot', 'prog', 'com', 'pago', 'ext', 'defecto', 'instr', 'otro'];") && fs.existsSync('pruebas-v436.js'),
     'v1.436: el importador conoce los tipos de correo del Aconex de ANIN (33 contractuales y 5 que no), cierra el reloj con su respuesta y reparte cada fila al proyecto de su contrato; bateria pruebas-v436.js'); }
{ const c437 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), g437 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(c437.includes('function gpEstadoCorreo(estados) {') && c437.includes('function gpEmparejaHilos(originales, correos) {') && c437.includes("else if (ea === 'Respondido') estado = 'resp-aconex';") &&
     c437.includes('async function gpGuardaPorTandas(cambios, aviso, tanda) {') && c437.includes('let GP_ID_N = 0;') && g437.includes('GS_FOTOS = 104, GS_MAX_LOTE = 5000;') &&
     g437.includes("estadoAconex: gsUno(o.estadoAconex, ['Pendiente', 'Vencido', 'Respondido', 'Cerrado', 'N/A'], '')") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v437.js'),
     'v1.437: el Excel real de Aconex (encabezado, una linea por destinatario, «Estatus» y hilos «Re:»): marca por el estado en Aconex, cada comunicacion con su respuesta y sin el tope de 1000; bateria pruebas-v437.js'); }
{ const c438 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), g438 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(c438.includes('function gpImpacto(texto, IP) {') && c438.includes('function gpCargaDe(x, fila, riP) {') && c438.includes('function gpEvIncid(C, p) {') && c438.includes('function gpImpactoMemo(texto, IP) {') &&
     !/L\.incVencidas/.test(c438) && g438.includes('incDias: 30, incAntV: 20, incAntA: 40, incAltoA: 1, incAltoR: 3') && g438.includes("'dfUbicaIncidencias', 'dfClaveFila', 'dfClaveArchivo', 'dfNormNombre', 'dfSinExt'") &&
     /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v438.js'),
     'v1.438: las incidencias de la gestion por su antiguedad a la fecha de los datos (no por la fecha de vencimiento), su impacto leido del texto (Alto = contractual + cambio fuerte al diseño) y si se cargan en planos o modelos; bateria pruebas-v438.js'); }
{ const c439 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), g439 = fs.readFileSync('gestion-servidor.js', 'utf8'), s439 = fs.readFileSync('server.js', 'utf8'), o439 = fs.existsSync('onedrive-servidor.js') ? fs.readFileSync('onedrive-servidor.js', 'utf8') : '';
  ok(o439.includes("const ALCANCE = 'offline_access User.Read Files.Read.All';") && o439.includes("app.get('/api/onedrive/archivo', requirePortal,") && s439.includes("require('./onedrive-servidor').monta(app,") &&
     s439.indexOf("require('./onedrive-servidor').monta(app,") < s439.indexOf("app.use('/api', (req, res) => res.status(404)") && c439.includes('async function gpOdRevisa(C, ids) {') && c439.includes("['contrPsc', 'Contractual PSC',") &&
     c439.includes('function gpContratoDe(r, pcfg) {') && g439.includes("const GS_LADOS = ['ANIN', 'Contratista', 'Supervisión'];") && fs.existsSync('ONEDRIVE-CONFIGURAR.md') && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v439.js'),
     'v1.439: la carpeta de OneDrive con los Excel de Aconex (cuenta Microsoft del administrador, permiso de solo lectura cifrado, aviso y revision con la ventana de importar, una subcarpeta por proyecto) y el PSC con la supervision (dos semaforos, plazos y «Le toca a la supervision»); bateria pruebas-v439.js'); }
{ const a482 = fs.existsSync('public/js/analisis-interferencias.js') ? fs.readFileSync('public/js/analisis-interferencias.js', 'utf8') : '', h482 = fs.existsSync('public/js/tablero-html.js') ? fs.readFileSync('public/js/tablero-html.js', 'utf8') : '';
  ok(/if \(F\.no && F\.no\.length && excepto !== 'no'\)/.test(a482) && /function axQuitaCard\(\)/.test(a482) && /function axResalta\(s, ws\)/.test(a482) && /function axCeldaEl\(e, ws, nivFila\)/.test(a482) && /function quitada\(r, i\)/.test(h482) && /id="quita"/.test(h482) && fs.existsSync('pruebas-v482.js'),
     'v1.482: interferencias integrales — «Quitar del resultado» (por nombre, familia o tipo; sin volver a analizar) en la pantalla y en el HTML exportado; la lista dice el tipo de cada elemento y resalta lo buscado; bateria pruebas-v482.js'); }
{ const t481 = fs.existsSync('public/js/tablas-plan.js') ? fs.readFileSync('public/js/tablas-plan.js', 'utf8') : '', x481 = fs.existsSync('public/js/exporta-anin.js') ? fs.readFileSync('public/js/exporta-anin.js', 'utf8') : '';
  ok(/const specTablero = \(\) =>/.test(t481) && /const resumenTablero = \(filaDe\) =>/.test(t481) && /function resumenHtml\(T\)/.test(x481) && /<span class="pct">/.test(x481) && /E\.alCambiar = function/.test(x481) && /ENLACE\.filtraFila = function/.test(x481) && /if \(TP\.aislo\) \{ TP\.aislo = false;/.test(t481) && fs.existsSync('pruebas-v481.js'),
     'v1.481: el HTML de una tabla abre con un resumen gráfico (cifras, Modelo, Categoría y el primer parámetro) enlazado con la tabla en los dos sentidos; cada barra de los tableros dice su % del total; cerrar Tablas o Lookahead devuelve el modelo como estaba; bateria pruebas-v481.js'); }
{ const t480 = fs.existsSync('public/js/tablas-plan.js') ? fs.readFileSync('public/js/tablas-plan.js', 'utf8') : '', x480 = fs.existsSync('public/js/exporta-anin.js') ? fs.readFileSync('public/js/exporta-anin.js', 'utf8') : '';
  ok(/const COLK = /.test(t480) && /th\.draggable = true/.test(t480) && /id="tvOrd"/.test(t480) && /const TOPE_FILA = 20000, TOPE_HTML = 250000;/.test(t480) && /class="bot csvd"/.test(x480) && /data-d=/.test(x480) && fs.existsSync('pruebas-v480.js'),
     'v1.480: tablas de planificación — las columnas se ordenan arrastrando su encabezado (el orden vale en todas las exportaciones y se guarda con la tabla) y el HTML llega hasta el elemento (detalle aparte, se pinta al abrir o filtrar); bateria pruebas-v480.js'); }
{ const l479 = fs.existsSync('public/js/lookahead.js') ? fs.readFileSync('public/js/lookahead.js', 'utf8') : '', x479 = fs.existsSync('public/js/exporta-anin.js') ? fs.readFileSync('public/js/exporta-anin.js', 'utf8') : '', t479 = fs.existsSync('public/js/tablas-plan.js') ? fs.readFileSync('public/js/tablas-plan.js', 'utf8') : '';
  ok(l479.includes('10 · Protocolos') && !/lookaheadVar|Lookahead 4D variable/.test(l479) && fs.existsSync('public/js/protocolo-formatos.js') && fs.existsSync('public/css/cde-modulos.css') && /lookahead\/registro/.test(fs.readFileSync('lookahead-servidor.js', 'utf8')) && /lookahead\/firma/.test(fs.readFileSync('lookahead-servidor.js', 'utf8')) &&
     x479.includes('window.exportaAnin = { deDom, htmlDoc, pdfDoc, htmlTablero') && /id="laHtml"/.test(l479) && /id="laDash"/.test(l479) && /id="tvHtml"/.test(t479) && /id="tvDash"/.test(t479) && /js\/exporta-anin\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v479.js'),
     'v1.479: un solo «Lookahead 4D» con todo lo del «variable» del CDE v0.36.24 (diez pestañas, matriz, registro de calidad, firmas por rol, equipos), tablas con parámetros repetidos y 8 pestañas, y exportación institucional en HTML, PDF y tablero en las dos pantallas; bateria pruebas-v479.js'); }
{ const l478 = fs.existsSync('public/js/lookahead.js') ? fs.readFileSync('public/js/lookahead.js', 'utf8') : '';
  ok(l478.includes('function laMonta(V) {') && l478.includes('function laPrepara(V) {') && fs.existsSync('lookahead-servidor.js') && fs.existsSync('public/js/visor-video4d.js') && fs.existsSync('public/vendor/mp4-muxer.js') && fs.existsSync('public/conformidad.html') &&
     fs.readFileSync('public/js/modulos.js', 'utf8').includes("laAlternar(tiene('lookahead'))") && /data-m="lookahead"/.test(fs.readFileSync('public/index.html', 'utf8')) && /js\/lookahead\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v478.js'),
     'v1.478: módulo «Lookahead 4D» (el del CDE v0.35.8): seguimiento con las fechas del modelo en ocho pestañas, colorear por estado, línea de tiempo, video MP4, protocolos con conformidad y fotos, y la página de conformidades para celular; comparte la ventana con las tablas; bateria pruebas-v478.js'); }
{ const t477 = fs.existsSync('public/js/tablas-plan.js') ?fs.readFileSync('public/js/tablas-plan.js', 'utf8') : '', c477 = fs.existsSync('public/js/tablas-plan-calculo.js') ? fs.readFileSync('public/js/tablas-plan-calculo.js', 'utf8') : '';
  ok(t477.includes('function tpMonta(V) {') && t477.includes('function tpAlternar(on) {') && c477.includes('async function tpCalcula(S, t, avance) {') && fs.existsSync('public/js/excel-anin.js') &&
     fs.readFileSync('public/js/modulos.js', 'utf8').includes("tpAlternar(tiene('tablas'))") && /data-m="tablas"/.test(fs.readFileSync('public/index.html', 'utf8')) && /js\/tablas-plan\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v477.js'),
     'v1.477: módulo «Tablas de planificación» (el del CDE): tablas de metrados por niveles de parámetros, con pestañas, filtros, exclusiones, Excel institucional y recetas guardadas por proyecto; el cálculo va en el navegador sobre el índice del visor; bateria pruebas-v477.js'); }
{ const a476 = fs.readFileSync('public/js/analisis-interferencias.js', 'utf8'), i476 =fs.readFileSync('public/js/integral.js', 'utf8');
  ok(a476.includes("const c = s.split('-');") && a476.includes('anotaFuera(inf0.mod, por, inf0.cat)') && a476.includes('function axSinElementosMotivo(x) {') && a476.includes('axSinElementosHtml(R.sinElementos) +') &&
     i476.includes('(la misma regla que axEspecialidad de analisis-interferencias.js)') && /js\/analisis-interferencias\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v476.js'),
     'v1.476: análisis de interferencias — la especialidad de los nombres de 7 campos (Proyecto-Originador-Volumen-Nivel-Tipo-ESPECIALIDAD-…-Número) es el sexto campo aunque el código no esté en la lista, y el aviso «No entró ningún elemento de…» dice el motivo con cifras, modelo por modelo; bateria pruebas-v476.js'); }
{ const d475 = fs.readFileSync('public/js/disenio.js', 'utf8'), t475 =fs.existsSync('public/js/disenio-tablero.js') ? fs.readFileSync('public/js/disenio-tablero.js', 'utf8') : '';
  ok(d475.includes('function adUnicos(pares) {') && d475.includes('const u = adUnicos(adBandejas(A, B, AD.lim)); AD.filas = u.filas;') && t475.includes('function ddOcultaTechos() {') && t475.includes('function ddEsTecho(texto) {') &&
     t475.includes("if (AD.tipo === 'bandejas' && DD.sinTechos) techos = ddOcultaTechos();") && /js\/disenio-tablero\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v475.js'),
     'v1.475: auditor de diseño — la misma medida entre los mismos puntos se cuenta una sola vez (ya no salen pares ni capturas repetidas) y las capturas de bandejas se toman sin techos ni losas (casilla; al terminar el modelo vuelve a como estaba); bateria pruebas-v475.js'); }
{ const l474 = fs.existsSync('public/js/llenado-tablero.js') ? fs.readFileSync('public/js/llenado-tablero.js', 'utf8') : '';
  ok(l474.includes('function ldCompacta(base, dims, params, hueco, opc) {') && l474.includes('function ldCliente() {') && l474.includes('ldCliente.toString()') && l474.includes('ldCompacta(LD.base,') &&
     /js\/llenado-tablero\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v474.js'),
     'v1.474: el HTML del dashboard de «Llenado de parámetros» se filtra al abrirlo (parametro, grupo de la matriz, valor, buscador): lleva los elementos del ambito compactados y da las mismas cuentas que el visor; bateria pruebas-v474.js'); }
{ const t473 = fs.existsSync('public/js/tablero-html.js') ? fs.readFileSync('public/js/tablero-html.js', 'utf8') : '', d473 = fs.existsSync('public/js/disenio-tablero.js') ? fs.readFileSync('public/js/disenio-tablero.js', 'utf8') : '', h473 = fs.readFileSync('public/index.html', 'utf8');
  ok(t473.includes('function tabHtmlTrozos(') && t473.includes('tabCliente.toString()') && d473.includes('function ddDatos(') && d473.includes("'adDash'") && fs.readFileSync('public/js/analisis-interferencias-informe.js', 'utf8').includes('function axiHtmlTrozos(D, caps) { return tabHtmlTrozos(axiTablero(D), caps); }') &&
     /js\/tablero-html\.js\?v=548/.test(h473) && /js\/disenio-tablero\.js\?v=548/.test(h473) && fs.existsSync('pruebas-v473.js'),
     'v1.473: el HTML exportado del analisis de interferencias es un dashboard (cifras, matrices, barras y buscador filtran la lista y las capturas dentro del archivo) y el auditor de diseño trae su «Dashboard», exportable a HTML con las capturas de cada caso; bateria pruebas-v473.js'); }
{ const l472 = fs.existsSync('public/js/llenado-tablero.js') ? fs.readFileSync('public/js/llenado-tablero.js', 'utf8') : '', i472 = fs.readFileSync('public/js/analisis-interferencias-informe.js', 'utf8'), a472 = fs.readFileSync('public/js/analisis-interferencias.js', 'utf8');
  ok(l472.includes('function ldParam(mapaValores, ambito, conCero, idx, nG) {') && l472.includes('function ldHtml(D) {') && l472.includes("b.id = 'llDash'") && i472.includes('function axiHtmlTrozos(D, caps) {') && !/AXI_HTML_CAPS/.test(i472) &&
     a472.includes('data-axi="qLista"') && /js\/llenado-tablero\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v472.js'),
     'v1.472: el HTML del analisis de interferencias admite las capturas de TODAS (el PDF mantiene 100 por archivo); buscador en la lista de interferencias; y el DASHBOARD del llenado de parametros (barras, matriz de llenado, contenido de cada parametro, filtros con clic, ampliar, exportar HTML); bateria pruebas-v472.js'); }
{ const a471 = fs.readFileSync('public/js/analisis-interferencias.js', 'utf8'), i471 = fs.existsSync('public/js/analisis-interferencias-informe.js') ? fs.readFileSync('public/js/analisis-interferencias-informe.js', 'utf8') : '';
  ok(a471.includes('function axMatrizTipos(lista, els, tope) {') && a471.includes('function axReglasDeNombre(perfil)') && a471.includes('function axModo(m) {') && a471.includes('>Mostrar total de interferencias</button>') &&
     i471.includes('function axiHtml(D, caps) {') && i471.includes('function axiPdf(D, caps, parte, partes, totalCaps) {') && i471.includes('const AXI_PDF_CAPS = 100;') &&
     /js\/analisis-interferencias-informe\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v471.js'),
     'v1.471: analisis de interferencias: las reglas de texto miran el NOMBRE del elemento (ademas de familia y tipo), la matriz por tipo, los tres aislamientos de «Interferencias por conjuntos», «Mostrar total de interferencias», y el informe en HTML y PDF con las capturas elegidas (100 por PDF); bateria pruebas-v471.js'); }
{ const a470 =fs.existsSync('public/js/analisis-interferencias.js') ? fs.readFileSync('public/js/analisis-interferencias.js', 'utf8') : '', s470 = fs.readFileSync('server.js', 'utf8'), m470 = fs.readFileSync('public/js/modulos.js', 'utf8'), h470 = fs.readFileSync('public/index.html', 'utf8');
  ok(a470.includes('function axZonas(caja, els, max, profMax, eps) {') && a470.includes('function axParesDeZona(lista, elDe, z, tol, celdaMin, pasaPar, confirma, agrega) {') && a470.includes('function axDueno(tree, mi, h, raiz, catDe, todas) {') &&
     a470.includes('confirmaPorGeometria(a, b, tol, ctx)') && !/MAX_ELEMS/.test(a470) && s470.includes("app.post('/api/interf/ia', requireAuth,") && s470.includes("app.get('/api/interf/ultimo', requireAuth,") &&
     m470.includes("try { axAlternar(tiene('integral')); } catch (e) {}") && /js\/analisis-interferencias\.js\?v=548/.test(h470) && fs.existsSync('pruebas-v470.js'),
     'v1.470: el analisis de interferencias de todo el federado (por zonas, sin tope; cada pieza a su elemento del indice), lo que no entra elegido antes (categorias, familias, tipos, modelos y parejas de especialidades, recordado), dashboard con matriz por especialidad, Excel y la IA; bateria pruebas-v470.js'); }
{ const s469 = fs.readFileSync('server.js', 'utf8'), m469 = fs.readFileSync('public/js/modelos.js', 'utf8'), o469 = fs.existsSync('public/js/modelos-onedrive.js') ? fs.readFileSync('public/js/modelos-onedrive.js', 'utf8') : '', l469 = fs.readFileSync('public/js/modelos-local.js', 'utf8');
  ok(s469.includes('function mdBitAnota(pid, k, nombre, en) {') && s469.includes("app.get('/api/modelos/:pid/bitacora', requirePortal,") && s469.includes("app.get('/api/modelos/:pid/indices', requirePortal,") && s469.includes("const MD_HIST_MAX = Number(process.env.MODELOS_HISTORIAL_MAX) || 400;") &&
     o469.includes('async function odAlCache(cache, pid, k, info) {') && o469.includes('async function odReponeProyecto() {') && l469.includes("typeof odAlCache === 'function' && cache && await odAlCache(cache, pid, k, info)") && m469.includes('async function moExtraccion(antigua) {') &&
     /js\/modelos-onedrive\.js\?v=548/.test(fs.readFileSync('public/modelos.html', 'utf8')) && fs.existsSync('pruebas-v469.js'),
     'v1.469: cada version extraida en la carpeta de OneDrive (desde el navegador; sin registrar nada en Microsoft), el indice perdido vuelve al servidor desde ahi, versiones anteriores, una foto por version (hasta 400) y la bitacora; bateria pruebas-v469.js'); }
{ const e468 = fs.readFileSync('public/js/exporta-indice.js', 'utf8'), m468 = fs.readFileSync('public/js/modelos.js', 'utf8'), s468 = fs.readFileSync('server.js', 'utf8');
  ok(e468.includes("P.sg = Q.get('sinGeometria') === '1';") && e468.includes('if (P.sg) sinMallas();') && !e468.includes("'~sg'") && e468.includes("geometria: P.sg ? 'sin' : 'con'") && e468.includes('medida: medidaAhora()') &&
     m468.includes("location.href = moUrlVisor(m, c) + (conGeo ? '' : '&sinGeometria=1');") && (m468.match(/id="mExtraerGeo"/g) || []).length === 3 && s468.includes('function mdMedida(x) {') && s468.includes('if (s.m.geometria) r.geometria = s.m.geometria;') &&
     !fs.existsSync('public/js/modelos-prueba-sg.js') && !/modelos-prueba-sg/.test(fs.readFileSync('public/modelos.html', 'utf8')) && /js\/exporta-indice\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v468.js'),
     'v1.467-v1.468: la extraccion SIN geometria (skipMeshLoad: mismas cifras, mas rapida) es la principal; «o con geometria», como antes; el servidor guarda como se extrajo y cuanto tardo; la prueba aparte de la v1.467 se retira; bateria pruebas-v468.js'); }
{ const s466 = fs.readFileSync('server.js', 'utf8'), m466 = fs.readFileSync('public/js/modelos.js', 'utf8'), d466 = fs.readFileSync('public/js/modelos-dimensiones.js', 'utf8'), l466 = fs.readFileSync('public/js/modelos-local.js', 'utf8');
  ok(s466.includes('const G = MDD.agrupa([...presentes]') && d466.includes('function codigoDim(param) {') && d466.includes('function agrupa(nombres) {') && m466.includes('async function moDimPorModelo() {') && l466.includes('function ivLlenadoDe(f, nombres, conCero) {') &&
     /modelos-dimensiones\.js\?v=548/.test(fs.readFileSync('public/modelos.html', 'utf8')) && fs.existsSync('pruebas-v466.js'),
     'v1.466: el codigo concatenado (A302-, A401-) dice la dimension aunque no haya librería y nunca es prefijo de contratista; el mismo parametro en varios grupos es uno; en un federado, en que modelo esta cada parametro; bateria pruebas-v466.js'); }
{ const s465 = fs.readFileSync('server.js', 'utf8'), m465 = fs.readFileSync('public/js/modelos.js', 'utf8'), d465 = fs.readFileSync('public/js/modelos-dimensiones.js', 'utf8');
  ok(s465.includes("app.put('/api/modelos/libreria', requirePortal,") && s465.includes('const cfg = mdDimCfg(), lib = mdLib(), out = mdHistSerie(h, cfg, lib);') && m465.includes('async function moDimImporta(archivo) {') &&
     d465.includes('function leeLibreria(hojas) {') && d465.includes("const PREFIJOS_DEF = ['CGM_'];") && /modelos-dimensiones\.js\?v=548/.test(fs.readFileSync('public/modelos.html', 'utf8')) && fs.existsSync('pruebas-v465.js'),
     'v1.465: los graficos de parametros salen de la librería maestra que importa el administrador (columna «Dimension») y el contratista de su prefijo (CGM_ y los que se reconocen solos), con lo que falta de la librería; bateria pruebas-v465.js'); }
{ const s464 = fs.readFileSync('server.js', 'utf8'), m464 = fs.readFileSync('public/js/modelos.js', 'utf8'), h464 = fs.readFileSync('public/modelos.html', 'utf8');
  ok(s464.includes("const MDD = require('./public/js/modelos-dimensiones.js');") && s464.includes("app.get('/api/modelos/:pid/historial', requirePortal,") && s464.includes("app.put('/api/modelos/dimensiones', requirePortal,") &&
     m464.includes('function moDimSvg(d, serie, sel) {') && m464.includes('function moPintaConteo() {') && h464.includes('<section id="mDer">') && fs.existsSync('public/js/modelos-dimensiones.js') &&
     /modelos-dimensiones\.js\?v=548/.test(h464) && fs.existsSync('pruebas-v464.js'),
     'v1.464: «Modelos DEO - Estudios» en tres columnas (proyectos | Proyecto -> Modelo (Carpeta), «Gráficos de parámetros» / «Metrados» | conteo de archivos) y los graficos 3D, 4D, 5D, 7D y Contratista por fecha de extraccion, con la ventana «Dimensiones»; bateria pruebas-v464.js'); }
{ const s463 = fs.readFileSync('server.js', 'utf8');
  ok(s463.includes('function moConteoGuarda(pid, j, lista, desglose, por) {') && s463.includes('if (job.automatico) {') && s463.includes("modelosDeFilas(d.filas), des, quienLee);") &&
     /js\/portal\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v463.js'),
     'v1.463: la actualizacion automatica del portal de proyectos (sus horas y sus proyectos marcados) deja al dia tambien el conteo de «Modelos DEO - Estudios», con la misma lectura; bateria pruebas-v463.js'); }
{ const g462 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), p462 = fs.readFileSync('public/js/portal.js', 'utf8'), s462 = fs.readFileSync('server.js', 'utf8');
  ok(g462.includes("alArch: () => { const al = gpAlertaDe(C, arg); if (al) gpVeArchivos(al); },") && p462.includes('function poVeArchivos(claves, nombre) {') && p462.includes("if (!(PO_ENLACE || PO.esAdmin || (PO.miembro && PO.pestana === 'ax'))) return '';") &&
     p462.includes('async function poExcelInst(X, wbX, m, logo) {') && s462.includes("const ENLACE_EXPORTA = new Set(['/vendor/xlsx.full.min.js', '/vendor/exceljs.min.js', '/img/anin-logo.png']);") &&
     fs.existsSync('public/img/anin-logo.png') && fs.existsSync('public/vendor/exceljs.min.js') && /js\/portal\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v462.js'),
     'v1.462: «Ver la evidencia» de las alertas de archivos lleva a «Estado de flujos de revision» con esos archivos; el enlace compartido exporta (sin la Estimacion de avance); HTML, Excel y PDF con el logo y el formato de ANIN; bateria pruebas-v462.js'); }
{ const g461 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8');
  ok(g461.includes("function gpLocK() { return (GP.reg && GP.reg.pid) || '*'; }") && g461.includes('(GP.locs || (GP.locs = {}))[k] = E;') && g461.includes("regCarpAct: () => gpLocAbre(C, true),") && g461.includes('<button data-gpcp="olvida"') &&
     /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v461.js'),
     'v1.461: la carpeta de los Excel de Aconex es de cada proyecto (quitarla en uno no toca a los demas); «↻ Actualizar» la vuelve a leer y lleva a «Revisar e importar» solo los Excel nuevos; bateria pruebas-v461.js'); }
{ const g460 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), p460 = fs.readFileSync('public/js/portal.js', 'utf8');
  ok(g460.includes('function gpGCarpetas(g, pred) {') && g460.includes('function gpAlCarpBarra(pid, cs) {') && g460.includes("(n[k] && !dk ? '<span class=\"n\">' + n[k] + '</span>' : '')") &&
     g460.includes("poCambiaPestana('fi', { 'i:n': nums }, al.titulo);") && p460.includes('function poCambiaPestana(v, filtros, nombre) {') &&
     /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v460.js'),
     'v1.460: dentro del proyecto, «Dashboard Aconex» y «Alertas propuestas» sin numeros; la barra de carpetas del reporte en «Alertas propuestas» (las alertas se recalculan con ellas); «Ver la evidencia» de las de incidencias abre «Detalle de incidencias» con esas incidencias; bateria pruebas-v460.js'); }
{ const g459 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8');
  ok(g459.includes("const GP_DOCK_PESTS = [['registro', 'Dashboard Aconex'], ['alertas', 'Alertas propuestas']];") && !/\['dash', 'Dashboard DEO'\]/.test(g459) && g459.includes('const GP_AV_DASH = [1, 2];') &&
     g459.includes("res: graf(g(4)) + graf(g(5)), fila: graf(g(7))") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v459.js'),
     'v1.459: sin la pestaña «Dashboard DEO»; dentro del proyecto, «Dashboard Aconex»; los graficos acomodados (1 y 2 al costado del avance, 4 y 5 en el resumen, 7 con los graficos chicos, 10 al costado de la evolucion; «Supervisión» debajo de «Por organización»); bateria pruebas-v459.js'); }
{ const g458 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8');
  ok(g458.includes('function gpAvDash(C, V, S) {') && g458.includes('function gpAvDashClic(dim, k, i) {') && g458.includes('const GP_AV_DASH = [1, 2];') &&
     g458.includes("const iE = R && R.key ? Dd.findIndex(d => d.c.key === R.key) : -1, iU = iE >= 0 ? iE : nC - 1, ult = Dd[iU], ant = Dd[iU - 1] || null;") &&
     /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v458.js'),
     'v1.458: los cuatro numeros del avance, del reporte elegido; los graficos 1, 2, 4, 5 y 7 del Dashboard DEO a la derecha del avance y el 10 a la derecha de la evolucion (de lo que se ve en el registro; filtran todo); bateria pruebas-v458.js'); }
{ const g457 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8');
  ok(g457.includes('function gpDcAmbosHtml(V, S) {') && g457.includes('P.ambos = (z) => !S.ambos || (z.lado.c && z.lado.s);') && g457.includes("else if (id === 'gp-pva') {") &&
     /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v457.js'),
     'v1.457: «En los dos contratos» en el resumen del registro (cuales van en las dos hojas del document control, la cuenta contratista + supervision − en los dos = distintas, «Ver cuáles»); bateria pruebas-v457.js'); }
{ const g456 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8');
  ok(g456.includes('function gpDashPizza(g, F) {') && g456.includes("G.push({ n: 1, tipo: 'pizza', dim: 'es', tit: '1. ESTADO GENERAL DE COMUNICACIONES'") && g456.includes("g.tipo === 'pizza' ? gpDashPizza(g, F)") &&
     /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v456.js'),
     'v1.456: el grafico 1 del «Dashboard DEO» como el de Obras (la torta con las partes menores separadas, su sombra, «Estado; n; %» y la leyenda a la derecha; filtra y se agranda); bateria pruebas-v456.js'); }
{ const g455 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), s455 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(g455.includes('function gpLeeLibro(XL, datos, nombre) {') && g455.includes("const GP_DC_SUPER = ['org', 'SUPERVISION', 10, 'gp-pvs'];") && g455.includes('function gpCtosDe(r, k) {') && g455.includes('const GP_LECTOR = 2;') &&
     g455.includes("seg('uf', 'Tipo de proyecto', GP_DASH_UF") && s455.includes("cto2: 3, cto2Nombre: 300") && s455.includes("lector: gsEntero(o.lector, 0, 99) || 0") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v455.js'),
     'v1.455: la supervision del reporte del document control (se leen todas sus hojas, «DATA CONT» y «Super»; la retroalimentacion va en los dos contratos), el RESUMEN y el Excel con «SUPERVISION», lo importado antes se vuelve a leer; «Tipo de proyecto» en vez de «Unidad funcional»; bateria pruebas-v455.js'); }
{ const g454 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), s454 = fs.readFileSync('gestion-servidor.js', 'utf8'), p454 = fs.readFileSync('public/js/portal.js', 'utf8');
  ok(g454.includes('function gpPestDash(C) {') && g454.includes('function gpDashDatos(C, S, pidFijo) {') && g454.includes('function gpLibroDash(XL, V, G, meta) {') && g454.includes('dash: gpPestDash,') &&
     s454.includes("uf: gsTxt(o.uf, 60) };") && p454.includes("const dash = GP.pest === 'dash';") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v454.js'),
     'v1.454: el «Dashboard DEO» (el tablero de comunicaciones vencidas de la Subdireccion de Obras con el registro y los reportes del document control): el total, los diez graficos y los filtros, dinamicos y agrandables; su Excel en el formato de Obras, HTML y PDF; la unidad funcional y la prioridad del administrador; el importador lee el reporte de Obras; bateria pruebas-v454.js'); }
{ const p453 = fs.readFileSync('public/js/portal.js', 'utf8'), v453 = fs.readFileSync('server.js', 'utf8');
  ok(v453.includes("html: fgReporte(pid, g, { sinPlan: !!req.enlaceOk })") && !v453.includes('enSinPlan') && v453.includes("function enVeDe(e) { const v = (e && e.ve) || {}; return { aconex: v.aconex === true }; }") &&
     p453.includes("(PO_ENLACE ? PO_SIN_ESTIMACION : '');") && !p453.includes('poSinEst') && !p453.includes('pEnVeEst') && /js\/portal\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v453.js'),
     'v1.453: la Estimacion de avance siempre bloqueada en el enlace compartido (como en la v1.381, aunque el enlace se haya guardado con ella en la v1.452); en cada enlace solo se elige «Aconex»; bateria pruebas-v453.js'); }
{ const g452 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), p452 = fs.readFileSync('public/js/portal.js', 'utf8'), v452 = fs.readFileSync('server.js', 'utf8');
  ok(g452.includes('function gpRepVista(D, pid, ver) {') && g452.includes('function gpRepSelector(C, S) {') && g452.includes('data-gpcp="todos"') && g452.includes('const GP_ESCRIBE = new Set(') &&
     p452.includes('function poExporta(tipo, p) {') && p452.includes('id="pEnVeAx" checked') && v452.includes("app.post('/api/portal-enlaces/:id/ve'") &&
     fs.readFileSync('gestion-servidor.js', 'utf8').includes("app.get('/api/enlace/gestion'") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v452.js'),
     'v1.452: el enlace compartido ve «Flujos Autodesk Forma» y «Aconex» en solo lectura (la casilla «Aconex» por enlace); el registro muestra el reporte que eliges (el ultimo por defecto) y el avance y la evolucion todos; exportar los reportes del proyecto en HTML, Excel y PDF; bateria pruebas-v452.js'); }
{ const g451 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), s451 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(g451.includes('function gpEtiquetaAsunto(asunto) {') && g451.includes('function gpOtroProyecto(D, lista) {') && g451.includes('function gpOtroVentana(C) {') && g451.includes('function gpAvanceHtml(V, S) {') &&
     g451.includes("o.registroTodo = o.registro;") && s451.includes("if (clase === 'ex') {") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v451.js'),
     'v1.451: las comunicaciones de otro proyecto (el asunto nombra otro proyecto que el de su contrato): el aviso, la ventana para excluirlas (o dejarlas) y su Excel; excluidas no cuentan en ninguna parte; y «Avance de las comunicaciones del document control» (cuatro numeros, el ritmo y dos lineas acumuladas, enlazado con el registro); bateria pruebas-v451.js'); }
{ const g450 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), s450 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(g450.includes('function gpLoteUnico(cands, filas) {') && g450.includes('function gpReportesDeFilas(filas, cands, op, hoy) {') && g450.includes('function gpEvolucionHtml(V, S) {') && g450.includes('function gpJuntaPlan(D, pid) {') &&
     g450.includes('function gpLocEsTiempo(nombre) {') && g450.includes('data-gpcp="modo"') && s450.includes('function gsReporte(o) {') && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v450.js'),
     'v1.450: la carpeta de un proyecto con una subcarpeta por mes (un proyecto, no uno por mes), las repetidas de varios reportes se juntan al importar (y «Juntar repetidas» para las que ya estaban), cada Excel guarda su reporte y «Evolución por reporte del document control» (una columna por reporte, abiertas o todo, por estado o tipo, entraron y salieron; enlazada con el registro); bateria pruebas-v450.js'); }
{ const g449 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8');
  ok(g449.includes('<button data-gpa="regCarpeta"') && g449.includes('function gpLocEstructura(lista') && g449.includes('function gpLocVentana(C, aviso, E0) {') && g449.includes('function gpLocRevisa(C, ids, m) {') &&
     g449.includes("inp.setAttribute('webkitdirectory', '')") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v449.js'),
     'v1.449: «Importar carpeta» en el registro: una carpeta del equipo con sus subcarpetas (un proyecto cada una) y sus reportes de Aconex reconocidos, nuevos o ya importados; se revisan e importan con la misma ventana (los archivos no se suben); bateria pruebas-v449.js'); }
{ const p448 = fs.readFileSync('public/js/portal.js', 'utf8'), g448 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8');
  ok(p448.includes("['2', 'Estado de incidencias'], ['4', 'Estado de flujos de revision']") && p448.includes("const RANURAS = [['graf', true, '', '']") && p448.includes('function poColumnasPersonas(inc, Fi, dim, titulo) {') &&
     p448.includes('function poAxfEnlaza(p) {') && p448.includes("{ id: 'px-g:estado de revisión', sel: sG('estado de revisión') }") && g448.includes("ref: (z) => !S.ref || txt(z.dc[3]) === S.ref") &&
     /js\/portal\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v448.js'),
     'v1.448: «Estado de incidencias» con los graficos de flujos e incidencias arriba de los acumulados («Creado por» en barras verticales en Oxapampa); «Graficos complementarios» al final de la barra; «Aconex y flujos de revision» con «Meses», «Buscar», las donas «Estado de revision» y celdas que eligen; las celdas del «Registro ACONEX» tambien; bateria pruebas-v448.js'); }
{ const p447 = fs.readFileSync('public/js/portal.js', 'utf8'), g447 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8');
  ok(p447.includes("b('docs', 'Flujos Autodesk Forma', PO.pestana !== 'ax')") && p447.includes("(poAconexVisible() ? b('ax', 'Aconex', PO.pestana === 'ax') : '')") && p447.includes('function poAcumDosCaja(inc, Fi, det) {') &&
     p447.includes('function poAxfHtml(p, det) {') && p447.includes('function poPortDevuelve() {') && p447.includes("function poAconexVisible() { return (PO_ENLACE ? !!(PO.enlace && PO.enlace.ve && PO.enlace.ve.aconex) : !!(PO.esAdmin || PO.miembro)) && typeof gpDock === 'function'; }") &&   // (v1.452: y el enlace que lo incluye)
     g447.includes("const GP_DOCK_PESTS = [['registro', 'Dashboard Aconex'], ['alertas', 'Alertas propuestas']];") && g447.includes('function gpDock(host, pid) {') &&
     /js\/portal\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v447.js'),
     'v1.447: el tablero del proyecto en dos botones: «Flujos Autodesk Forma» (Estimacion de avance, Estado de incidencias y documentos con los graficos de la portada y el acumulado de abiertas y cerradas, Estado de flujos de revision, Graficos complementarios, Detalle de incidencias y, solo en Oxapampa, Aconex y flujos de revision) y «Aconex» (Registro ACONEX y Alertas propuestas, solo del equipo); bateria pruebas-v447.js'); }
{ const g446 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), s446 = fs.readFileSync('gestion-servidor.js', 'utf8'), o446 = fs.readFileSync('onedrive-servidor.js', 'utf8');
  ok(g446.includes('function gpCargasVentana(C) {') && g446.includes('function gpCargaQuita(g, despues) {') && g446.includes('function gpArmaCargas(nuevos, upd, ctos, op, ahora, nuevoId') && g446.includes('<button data-gpa="regCargas"') &&
     s446.includes('function gsQuitaCarga(doc, b, rol, ahora) {') && s446.includes("app.post('/api/gestion/carga/quitar', requirePortal,") && o446.includes("a.accion === 'descartado' || a.accion === 'quitado' ? a.accion : 'importado'") &&
     /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v446.js'),
     'v1.446: «Excel cargados» en el registro contractual: cada Excel importado queda como una carga; «Ver en la tabla» y «Quitar del registro» (borra lo que agrego y devuelve lo que actualizo; tambien lo cargado antes y desde la carpeta de OneDrive); bateria pruebas-v446.js'); }
{ const g445 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), s445 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(g445.includes('function gpLibroDC(XL, filas, notas) {') && g445.includes('function gpRegVista(C) {') && g445.includes('<details class="gpMes"') && g445.includes("paraOrg: /^(to org(anization)?|para organizaci[oó]n|") &&
     s445.includes('deNombre: gsTxt(o.deNombre, 120), deOrg: gsTxt(o.deOrg, 160), para: gsTxt(o.para, 300), paraOrg: gsTxt(o.paraOrg, 300), ctoNombre: gsTxt(o.ctoNombre, 300),') && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v445.js'),
     'v1.445: el registro contractual en el formato del reporte del document control (DATA y RESUMEN: por organizacion, por tipo y por responsable), con «Meses» y el reloj NEC al lado; el Excel igual; bateria pruebas-v445.js'); }
{ const p444 = fs.readFileSync('public/js/portal.js', 'utf8'), r444 = fs.readFileSync('reporte-forma.js', 'utf8');
  ok(p444.includes("['acum', true, 'Gráfico acumulado de incidencias', 'Sin incidencias con lo elegido.']") && p444.includes('function poCruce(det, incTodas, flTodos, fi, ff, Fi, Ff, LZ) {') && p444.includes('function poPortClicFlujos(e) {') && p444.includes('function poRepZoomClic(e) {') &&
     r444.includes('if (typeof d === "function" && !__sinDocPred) r = r.filter(d);') && r444.includes('window.__repIncFila = function (x)') && /js\/portal\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v444.js'),
     'v1.444: la portada del portafolio solo con lo pedido (acumulado, las dos donas, la tabla de archivos, 7 graficos y las dos tablas) y todo dinamico entre si (lo elegido en el portal tambien acota el acumulado, las donas y los archivos; la dona de flujos filtra todo); bateria pruebas-v444.js'); }
{ const d443 = fs.readFileSync('gestion-codificacion.js', 'utf8'), g443 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(d443.includes("const CD_SIN_DESC = 'Sin descripción en Forma', CD_DESC_NO = 'Descripción no reconocida';") && d443.includes('function cdDescClave(desc) {') && d443.includes('const CD_ASIG = new Map();') &&
     g443.includes("if (/^d:/.test(k) && v && v.id) contenidos[k.slice(2)] = v.id;") && fs.existsSync('pruebas-v443.js'),
     'v1.443: «No reconocido» en dos («Sin descripción en Forma» y «Descripción no reconocida») y las descripciones que no reconozco, con «Es...» para asignarlas (solo el administrador); bateria pruebas-v443.js'); }
{ const d442 = fs.readFileSync('gestion-codificacion.js', 'utf8'), g442 = fs.readFileSync('gestion-servidor.js', 'utf8');
  ok(d442.includes('function cdBarraCarpetas(x, sel) {') && d442.includes('function cdAlcances(A, cfg) {') && d442.includes('function cdRepetidos(docs, todos) {') &&
     g442.includes("if ('carpetas' in b || 'ruta' in b) doc['c:' + pid] = {") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v442.js'),
     'v1.442: «Codificación» con la barra de carpetas del reporte (varias por nivel, en cascada, guardada por proyecto), la ruta, la busqueda, las fechas y el formato; el Excel, de las carpetas elegidas; bateria pruebas-v442.js'); }
{ const a441 = fs.readFileSync('public/js/app.js', 'utf8');
  ok(a441.includes('function dfSeleccionDocs(f) {') && a441.includes("const otrosSel = typeof dfSeleccionDocs === 'function' ? dfSeleccionDocs(DF.f || {}) : [];\n  if (carpeta || otrosSel.length) {") && a441.includes('const conSel = !!(carpSel || selDocs.length || fSel.desde || fSel.hasta);') &&
     a441.includes('               dfSeleccionDocs,') && /js\/app\.js\?v=548/.test(fs.readFileSync('public/index.html', 'utf8')) && fs.existsSync('pruebas-v441.js'),
     'v1.441: el usuario (y la busqueda y el estado de revision) tambien mueven las incidencias de la carpeta seleccionada y los flujos de revision del reporte de Forma, por el documento; bateria pruebas-v441.js'); }
{ const c440 = fs.readFileSync('public/js/gestion-portafolio.js', 'utf8'), g440 = fs.readFileSync('gestion-servidor.js', 'utf8'), d440 = fs.existsSync('gestion-codificacion.js') ? fs.readFileSync('gestion-codificacion.js', 'utf8') : '';
  ok(d440.includes('function cdAlinea(P, E, cod) {') && d440.includes('function cdTipoAcorde(tipo, cont, est) {') && d440.includes("anin: { id: 'anin', nombre: 'Librería Maestra ANIN'") && d440.includes("p11: { id: 'p11', nombre: 'Paquete 11 (GHEMET)'") &&
     !fs.existsSync('public/js/gestion-codificacion.js') && g440.includes("app.get('/api/gestion/codificacion.js', requirePortal, (req, res) => {") && g440.includes("if (!r.admin) { res.status(403).json({ error: 'solo-administrador'") &&
     c440.includes('const GP_SOLO_ADMIN = { codif: true };') && c440.includes("s.src = '/api/gestion/codificacion.js?v=548'") && /js\/gestion-portafolio\.js\?v=548/.test(fs.readFileSync('public/portal.html', 'utf8')) && fs.existsSync('pruebas-v440.js'),
     'v1.440: «Codificación» (solo el administrador): el mapeo de los codigos de todos los documentos de Forma contra la Libreria Maestra de ANIN o la codificacion del Paquete 11, parte por parte, con lo que contiene cada documento; bateria pruebas-v440.js'); }
{ const s435 = fs.readFileSync('server.js', 'utf8'), g435 = fs.existsSync('gestion-servidor.js') ? fs.readFileSync('gestion-servidor.js', 'utf8') : '', c435 = fs.existsSync('public/js/gestion-portafolio.js') ? fs.readFileSync('public/js/gestion-portafolio.js', 'utf8') : '',
    h435 = fs.readFileSync('public/portal.html', 'utf8'), p435 = fs.readFileSync('public/js/portal.js', 'utf8');
  ok(s435.includes("require('./gestion-servidor').monta(app, { requirePortal, requireAuth, leeJsonSeguro, guardaYRespalda, puedeEscribir, quienEs, RAIZ_DATOS, express, acxCabeceras, soloEditor,") &&
     g435.includes("app.get('/api/gestion', requirePortal, (req, res) => {") && g435.includes("app.get('/api/gestion/acuerdos-salas', requirePortal,") && g435.includes("app.get('/api/aconex/proyectos/:pid/correo', requireAuth,") &&
     g435.includes('function gsRol(req, puedeEscribir, quienEs) {') && c435.includes('function gpIndicadores(g, ctx) {') && c435.includes('function gpBandeja(lista, D, hoy) {') && c435.includes('function gpAlertas(lista, D, hoy) {') &&
     c435.includes('function gpInformeHtml(lista, B, alertas, D, op, hoy) {') && /<button id="pGestion"/.test(h435) && h435.includes("['js/gestion-comun.js?v=548', 'js/gestion-portafolio.js?v=548']") &&
     p435.includes("const bg = $p('pGestion'); if (bg) bg.style.display = (PO.esAdmin || PO.miembro) && !PO_ENLACE ? '' : 'none';") && fs.existsSync('pruebas-v435.js'),
     'v1.435: la gestion del portafolio (ficha de estado con evidencia, «Le toca a ANIN», registro contractual NEC con Excel y Aconex, alertas propuestas, tableros por fase y de acuerdos, informe semanal y foto semanal; solo ANIN); bateria pruebas-v435.js'); }
{ const r434 = fs.readFileSync('public/js/relacion-incidencias.js', 'utf8'), s434 = fs.readFileSync('server.js', 'utf8');
  ok(r434.includes("{ tipo: 'Planes', ext: [], cod: ['BEP', 'PEB'], pal: ['\"plan\"', '\"planes\"'], extResp: [], nombre: ['\"plan\"', '\"planes\"'] },") && r434.includes("extResp: ['dwf', 'dwfx'], nombre: ['plano', 'lamina'] },") &&
     r434.includes("if (dec.length === 1) return { tipo: dec[0].tipo, por: 'nombre' }; }") && r434.includes('function riTiposAlDia(r) {') && r434.includes('function riPorQueHtml(filas) {') &&
     s434.includes("lista(t.nombre).length ? { nombre: lista(t.nombre) } : {}) : null)") && fs.existsSync('pruebas-v434.js'),
     'v1.434: los planes ya no son "Planos" (tipo "Planes", el nombre decide antes que los codigos, un PDF sin señal ya no es plano) y de donde sale cada tipo; bateria pruebas-v434.js'); }
{ const s418 = fs.readFileSync('server.js', 'utf8'), p418 = fs.readFileSync('public/js/portal.js', 'utf8'), h418 = fs.readFileSync('public/portal.html', 'utf8');
  ok(s418.includes("const PORT_PID = '__portafolio';") && s418.includes('function fgPortafolioArchivos(permitido) {') && p418.includes('function poTableroPortafolio(host) {') && p418.includes("const PO_MULTI = new Set(['i:categoría', 'i:estado', 'f:estado',") &&
     h418.includes('#pListaCaja { display:none; }') && fs.existsSync('pruebas-v418.js'),
     'v1.418: la pantalla inicial con los graficos del tablero de todos los proyectos, tarjetas por tipologia, "Ver graficos de proyecto", seleccion multiple; bateria pruebas-v418.js'); }
{ const s417 = fs.readFileSync('server.js', 'utf8'), p417 = fs.readFileSync('public/js/portal.js', 'utf8');
  ok(s417.includes('function tokenVivoSesion(sid, tokenInicial) {') && s417.includes("const tk = typeof token === 'function' ? await token() : token;   // v1.417: el permiso vivo (una funcion) se resuelve en cada peticion") &&
     s417.includes("await fgAnaliza(pid, hub, tokenVivoSesion(req.session.sid, req.session.token), quienLee, job, false);") && s417.includes('function paAnotaSesion(c, req) {') &&
     p417.includes("const g = $p('pGenerar'); if (g) g.style.display = 'none';") && !p417.includes("if (!PO_ENLACE) setTimeout(() => poPrePortada(true), 300);") && fs.existsSync('pruebas-v417.js'),
     'v1.417: el permiso vivo en las lecturas largas, la actualizacion programada con la cuenta de quien la guarda, la barra sin "Tomar instantanea ahora" ni "Pre portada"; bateria pruebas-v417.js'); }
const srv416 = fs.readFileSync('server.js', 'utf8'), po416 = fs.readFileSync('public/js/portal.js', 'utf8');
ok(srv416.includes("app.put('/api/portal/actualizacion', requirePortal,") && srv416.includes("fgActualizaGuardados('programada ' + h, conf.proyectos)") && srv416.includes("const puedeGenerar = !!(req.session && req.session.pase && req.session.admin);") &&
   po416.includes('function poAutoAbre() {') && po416.includes("for (const id of ['pActualizar', 'pAuto'])") && fs.existsSync('pruebas-v416.js'),
   'v1.416: la actualizacion automatica del portal (dos horas, proyectos elegidos; solo administrador) y la barra solo para el administrador; bateria pruebas-v416.js');
ok(fs.readFileSync('public/js/interfaz-nueva.js', 'utf8').includes("function inAbrePropio(m, nombre) {") && fs.readFileSync('public/js/interfaz-nueva.js', 'utf8').includes("inAbrePropio(m, nombre); }, true);") &&
   fs.readFileSync('pruebas-v406.js', 'utf8').includes('v1.415: si el archivo del componente no cargo'),
   'v1.415: un clic en un componente con ventana propia nunca se queda en silencio (lo dice si su archivo no cargo o si falla); probado en pruebas-v406.js');
const srv = fs.readFileSync('server.js', 'utf8'), sup = fs.existsSync('supervision-servidor.js') ? fs.readFileSync('supervision-servidor.js', 'utf8') : '', html = fs.readFileSync('public/index.html', 'utf8'), inn = fs.readFileSync('public/js/interfaz-nueva.js', 'utf8');
const vl = fs.existsSync('public/js/verifica-levantamiento.js') ? fs.readFileSync('public/js/verifica-levantamiento.js', 'utf8') : '';
const fl = fs.existsSync('public/js/flujos-hospitalarios.js') ? fs.readFileSync('public/js/flujos-hospitalarios.js', 'utf8') : '';
const sa = fs.existsSync('public/js/sala-coordinacion.js') ? fs.readFileSync('public/js/sala-coordinacion.js', 'utf8') : '';
const iMonta = srv.indexOf("require('./supervision-servidor').monta(app, {"), i404 = srv.indexOf("app.use('/api', (req, res) => res.status(404).json({ error: 'no-existe', ruta: req.path }));");
ok(iMonta > 0 && i404 > iMonta && sup.includes("app.get('/api/levantamiento/:proj/incidencias', requireAuth, noVisitante(MSG_LEV)") && sup.includes("app.get('/api/sala/:c/eventos', requireAuth, (req, res) => {") &&
   sup.includes("'Cache-Control': 'no-cache, no-transform'") && sup.includes("app.put('/api/flujos/:proj/config', requireAuth, (req, res) => {") && fs.existsSync('pruebas-v415.js'),
   'v1.413: el servidor monta supervision-servidor.js ANTES del 404 de /api (incidencias con su version, la sala con eventos sin compresion, la configuracion de flujos); bateria pruebas-v415.js');
ok(vl.includes('await X.compara();') && vl.includes("W.vlAlterna = alterna;") && fl.includes("W.flAlterna = alterna;") && sa.includes("W.saAlterna = alterna;") &&
   /<script src="js\/verifica-levantamiento\.js\?v=548"><\/script>/.test(html) && /<script src="js\/flujos-hospitalarios\.js\?v=548"><\/script>/.test(html) && /<script src="js\/sala-coordinacion\.js\?v=548"><\/script>/.test(html),
   'v1.413: los tres componentes en el visor (Verificar levantamiento con "Comparar versiones", Flujos hospitalarios y la Sala en vivo)');
ok(inn.includes("['Analisis desde modelos', 'Verificar levantamiento', 'in-levanta', 'izq'],") && inn.includes("['Analisis desde modelos', 'Flujos hospitalarios', 'in-flujos', 'izq'],") && /js\/interfaz-nueva\.js\?v=548/.test(html),
   'v1.413: interfaz nueva con los dos componentes nuevos (token 481)');

console.log('--- 2. Bateria de la version ---');
for (const b of ['pruebas-v482.js','pruebas-v481.js','pruebas-v480.js','pruebas-v479.js','pruebas-v478.js','pruebas-v477.js','pruebas-v476.js','pruebas-v475.js','pruebas-v474.js','pruebas-v473.js','pruebas-v472.js', 'pruebas-v471.js', 'pruebas-v470.js', 'pruebas-v469.js', 'pruebas-v468.js','pruebas-v466.js', 'pruebas-v465.js', 'pruebas-v464.js', 'pruebas-v463.js', 'pruebas-v462.js', 'pruebas-v461.js', 'pruebas-v460.js', 'pruebas-v459.js', 'pruebas-v458.js', 'pruebas-v457.js', 'pruebas-v456.js', 'pruebas-v455.js', 'pruebas-v454.js', 'pruebas-v453.js', 'pruebas-v452.js', 'pruebas-v451.js', 'pruebas-v450.js', 'pruebas-v449.js', 'pruebas-v448.js', 'pruebas-v447.js', 'pruebas-v446.js', 'pruebas-v445.js', 'pruebas-v444.js', 'pruebas-v443.js', 'pruebas-v442.js', 'pruebas-v441.js', 'pruebas-v440.js', 'pruebas-v439.js', 'pruebas-v438.js', 'pruebas-v437.js', 'pruebas-v436.js', 'pruebas-v435.js', 'pruebas-v434.js', 'pruebas-v433.js', 'pruebas-v431.js', 'pruebas-v430.js', 'pruebas-v429.js', 'pruebas-v428.js', 'pruebas-v427.js', 'pruebas-v426.js', 'pruebas-v425.js', 'pruebas-v424.js', 'pruebas-v423.js', 'pruebas-v422.js', 'pruebas-v421.js', 'pruebas-v419.js']) {
  try { cp.execSync('node ' + b, { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  ' + b); }
  catch (e) { console.log('FALLO ' + b + '\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '')); fallos++; }
}
try { cp.execSync('node pruebas-v418.js', { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  pruebas-v418.js'); }
catch (e) { console.log('FALLO pruebas-v418.js\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '')); fallos++; }
try { cp.execSync('node pruebas-v417.js', { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  pruebas-v417.js'); }
catch (e) { console.log('FALLO pruebas-v417.js\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '')); fallos++; }
try { cp.execSync('node pruebas-v416.js', { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  pruebas-v416.js'); }
catch (e) { console.log('FALLO pruebas-v416.js\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '')); fallos++; }
try { cp.execSync('node pruebas-v415.js', { stdio: 'pipe', timeout: 1800000 }); console.log('  OK  pruebas-v415.js'); }
catch (e) { console.log('FALLO pruebas-v415.js\n' + (e.stdout ? e.stdout.toString().split('\n').filter(l => /^FALLO|== /.test(l)).join('\n') : '')); fallos++; }
if (fallos) { console.log('\n== ' + fallos + ' FALLOS =='); process.exit(1); }
console.log('\n== v1.383 EN ORDEN ==');
// La cadena anterior (v1.382 -> ... -> v1.7): todas las baterias de siempre.
try {
  cp.execSync('node verifica-v1.382.js', { stdio: 'pipe', timeout: 23400000 });
  console.log('== cadena v1.382 -> ... -> v1.7 SIGUE EN ORDEN ==');
} catch (e) {
  console.log('== ATENCION: fallo la cadena anterior ==');
  console.log(e.stdout ? e.stdout.toString().split('\n').filter(l => l.startsWith('FALLO')).join('\n') : '');
  process.exit(1);
}
