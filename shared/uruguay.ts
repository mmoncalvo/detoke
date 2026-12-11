// Departments and main localities of Uruguay, for the customer's zone (shared/location.ts).
// Localities: GeoNames places of 1,000+ inhabitants (via the all-the-cities package, CC BY 4.0), plus a few
// coastal ones of Canelones that GeoNames lists as part of other places. Coordinates are the town center.

export const DEPARTMENTS = [
  { code: 'AR', name: 'Artigas' },
  { code: 'CA', name: 'Canelones' },
  { code: 'CL', name: 'Cerro Largo' },
  { code: 'CO', name: 'Colonia' },
  { code: 'DU', name: 'Durazno' },
  { code: 'FS', name: 'Flores' },
  { code: 'FD', name: 'Florida' },
  { code: 'LA', name: 'Lavalleja' },
  { code: 'MA', name: 'Maldonado' },
  { code: 'MO', name: 'Montevideo' },
  { code: 'PA', name: 'Paysandú' },
  { code: 'RN', name: 'Río Negro' },
  { code: 'RV', name: 'Rivera' },
  { code: 'RO', name: 'Rocha' },
  { code: 'SA', name: 'Salto' },
  { code: 'SJ', name: 'San José' },
  { code: 'SO', name: 'Soriano' },
  { code: 'TA', name: 'Tacuarembó' },
  { code: 'TT', name: 'Treinta y Tres' },
] as const;

export type DepartmentCode = (typeof DEPARTMENTS)[number]['code'];

export interface Locality {
  /** Stable key: "soriano-dolores". */
  id: string;
  name: string;
  department: DepartmentCode;
  latitude: number;
  longitude: number;
}

const L = (department: DepartmentCode, name: string, latitude: number, longitude: number, slug: string): Locality => ({ id: slug, name, department, latitude, longitude });

/** By department, then the larger towns first. */
export const LOCALITIES: Locality[] = [
  // Artigas
  L('AR', 'Artigas', -30.4, -56.4667, 'artigas-artigas'),
  L('AR', 'Bella Unión', -30.2597, -57.5992, 'artigas-bella-union'),
  L('AR', 'Tomás Gomensoro', -30.4287, -57.4361, 'artigas-tomas-gomensoro'),
  L('AR', 'Baltasar Brum', -30.719, -57.326, 'artigas-baltasar-brum'),
  L('AR', 'Las Piedras', -30.262, -57.5817, 'artigas-las-piedras'),
  // Canelones
  L('CA', 'Ciudad de la Costa', -34.8167, -55.95, 'canelones-ciudad-de-la-costa'),
  L('CA', 'Las Piedras', -34.7302, -56.2191, 'canelones-las-piedras'),
  L('CA', 'Barros Blancos', -34.7524, -56.0026, 'canelones-barros-blancos'),
  L('CA', 'Pando', -34.7172, -55.9584, 'canelones-pando'),
  L('CA', 'La Paz', -34.7603, -56.2259, 'canelones-la-paz'),
  L('CA', 'Canelones', -34.5228, -56.2778, 'canelones-canelones'),
  L('CA', 'Santa Lucía', -34.4533, -56.3906, 'canelones-santa-lucia'),
  L('CA', 'Progreso', -34.6674, -56.2176, 'canelones-progreso'),
  L('CA', 'Paso de Carrasco', -34.8603, -56.0522, 'canelones-paso-de-carrasco'),
  L('CA', 'Colonia Nicolich', -34.8152, -56.0243, 'canelones-colonia-nicolich'),
  L('CA', 'Salinas', -34.7756, -55.8386, 'canelones-salinas'),
  L('CA', 'Parque del Plata', -34.7667, -55.7167, 'canelones-parque-del-plata'),
  L('CA', 'San Ramón', -34.2915, -55.9557, 'canelones-san-ramon'),
  L('CA', 'Joaquín Suárez', -34.735, -56.0347, 'canelones-joaquin-suarez'),
  L('CA', 'Sauce', -34.6519, -56.0643, 'canelones-sauce'),
  L('CA', 'Pinamar', -34.7778, -55.8167, 'canelones-pinamar'),
  L('CA', 'Tala', -34.3435, -55.7637, 'canelones-tala'),
  L('CA', 'Barra de Carrasco', -34.8772, -56.0297, 'canelones-barra-de-carrasco'),
  L('CA', 'Atlántida', -34.7719, -55.7584, 'canelones-atlantida'),
  L('CA', 'Toledo', -34.7381, -56.0947, 'canelones-toledo'),
  L('CA', 'Empalme Olmos', -34.6975, -55.8927, 'canelones-empalme-olmos'),
  L('CA', 'San Jacinto', -34.5446, -55.8715, 'canelones-san-jacinto'),
  L('CA', 'Santa Rosa', -34.4982, -56.0379, 'canelones-santa-rosa'),
  L('CA', 'Las Toscas', -34.7333, -55.7167, 'canelones-las-toscas'),
  L('CA', 'Migues', -34.4876, -55.6279, 'canelones-migues'),
  L('CA', 'Los Cerrillos', -34.605, -56.3564, 'canelones-los-cerrillos'),
  L('CA', 'San Bautista', -34.4402, -55.9586, 'canelones-san-bautista'),
  L('CA', 'Soca', -34.6843, -55.702, 'canelones-soca'),
  L('CA', 'Montes', -34.4934, -55.5622, 'canelones-montes'),
  L('CA', 'San Antonio', -34.4513, -56.0804, 'canelones-san-antonio'),
  L('CA', 'Juanicó', -34.5945, -56.2533, 'canelones-juanico'),
  L('CA', 'La Floresta', -34.7557, -55.6814, 'canelones-la-floresta'),
  L('CA', 'Aguas Corrientes', -34.5219, -56.3936, 'canelones-aguas-corrientes'),
  // Cerro Largo
  L('CL', 'Melo', -32.3703, -54.1675, 'cerro-largo-melo'),
  L('CL', 'Río Branco', -32.598, -53.3858, 'cerro-largo-rio-branco'),
  L('CL', 'Isidoro Noblía', -31.9622, -54.1231, 'cerro-largo-isidoro-noblia'),
  L('CL', 'Aceguá', -31.8718, -54.1635, 'cerro-largo-acegua'),
  L('CL', 'Tupambaé', -32.8333, -54.7667, 'cerro-largo-tupambae'),
  // Colonia
  L('CO', 'Colonia del Sacramento', -34.4626, -57.8398, 'colonia-colonia-del-sacramento'),
  L('CO', 'Carmelo', -34.0002, -58.284, 'colonia-carmelo'),
  L('CO', 'Juan Lacaze', -34.4189, -57.4528, 'colonia-juan-lacaze'),
  L('CO', 'Nueva Helvecia', -34.3, -57.2333, 'colonia-nueva-helvecia'),
  L('CO', 'Nueva Palmira', -33.8703, -58.4118, 'colonia-nueva-palmira'),
  L('CO', 'Rosario', -34.3167, -57.35, 'colonia-rosario'),
  L('CO', 'Tarariras', -34.2655, -57.6187, 'colonia-tarariras'),
  L('CO', 'Florencio Sánchez', -33.8778, -57.3717, 'colonia-florencio-sanchez'),
  L('CO', 'Ombúes de Lavalle', -33.9378, -57.8096, 'colonia-ombues-de-lavalle'),
  // Durazno
  L('DU', 'Durazno', -33.3806, -56.5236, 'durazno-durazno'),
  L('DU', 'Sarandí del Yi', -33.35, -55.6333, 'durazno-sarandi-del-yi'),
  L('DU', 'Villa del Carmen', -33.2394, -56.0094, 'durazno-villa-del-carmen'),
  L('DU', 'La Paloma', -32.7269, -55.5827, 'durazno-la-paloma'),
  L('DU', 'Santa Bernardina', -33.3536, -56.525, 'durazno-santa-bernardina'),
  L('DU', 'Blanquillo', -32.7667, -55.6333, 'durazno-blanquillo'),
  L('DU', 'Carlos Reyles', -33.0566, -56.4765, 'durazno-carlos-reyles'),
  // Flores
  L('FS', 'Trinidad', -33.5165, -56.8996, 'flores-trinidad'),
  // Florida
  L('FD', 'Florida', -34.0956, -56.2142, 'florida-florida'),
  L('FD', 'Sarandí Grande', -33.7333, -56.3333, 'florida-sarandi-grande'),
  L('FD', 'Casupá', -34.0999, -55.6481, 'florida-casupa'),
  L('FD', '25 de Mayo', -34.1892, -56.3394, 'florida-25-de-mayo'),
  L('FD', '25 de Agosto', -34.4117, -56.4022, 'florida-25-de-agosto'),
  L('FD', 'Alejandro Gallinal', -33.8625, -55.5426, 'florida-alejandro-gallinal'),
  L('FD', 'Cardal', -34.2906, -56.3889, 'florida-cardal'),
  // Lavalleja
  L('LA', 'Minas', -34.3759, -55.2377, 'lavalleja-minas'),
  L('LA', 'José Pedro Varela', -33.4545, -54.5359, 'lavalleja-jose-pedro-varela'),
  L('LA', 'Solís de Mataojo', -34.5995, -55.4681, 'lavalleja-solis-de-mataojo'),
  L('LA', 'José Batlle y Ordóñez', -33.4667, -55.1167, 'lavalleja-jose-batlle-y-ordonez'),
  L('LA', 'Mariscala', -34.0408, -54.7773, 'lavalleja-mariscala'),
  // Maldonado
  L('MA', 'Maldonado', -34.9, -54.95, 'maldonado-maldonado'),
  L('MA', 'San Carlos', -34.7912, -54.9182, 'maldonado-san-carlos'),
  L('MA', 'Piriápolis', -34.8629, -55.2747, 'maldonado-piriapolis'),
  L('MA', 'Punta del Este', -34.9475, -54.9338, 'maldonado-punta-del-este'),
  L('MA', 'Pan de Azúcar', -34.7787, -55.2358, 'maldonado-pan-de-azucar'),
  L('MA', 'Aiguá', -34.205, -54.7566, 'maldonado-aigua'),
  // Montevideo
  L('MO', 'Montevideo', -34.9033, -56.1882, 'montevideo-montevideo'),
  // Paysandú
  L('PA', 'Paysandú', -32.3171, -58.0807, 'paysandu-paysandu'),
  L('PA', 'Guichón', -32.3585, -57.1978, 'paysandu-guichon'),
  L('PA', 'Quebracho', -31.9353, -57.9014, 'paysandu-quebracho'),
  L('PA', 'San Félix', -32.3463, -58.1009, 'paysandu-san-felix'),
  L('PA', 'Piedras Coloradas', -32.3718, -57.609, 'paysandu-piedras-coloradas'),
  L('PA', 'Estación Porvenir', -32.3708, -57.8537, 'paysandu-estacion-porvenir'),
  // Río Negro
  L('RN', 'Fray Bentos', -33.1165, -58.3107, 'rio-negro-fray-bentos'),
  L('RN', 'Young', -32.6984, -57.6269, 'rio-negro-young'),
  L('RN', 'Nuevo Berlín', -32.9797, -58.0586, 'rio-negro-nuevo-berlin'),
  L('RN', 'San Javier', -32.6652, -58.1332, 'rio-negro-san-javier'),
  // Rivera
  L('RV', 'Rivera', -30.9053, -55.5508, 'rivera-rivera'),
  L('RV', 'Tranqueras', -31.2, -55.75, 'rivera-tranqueras'),
  L('RV', 'Vichadero', -31.7779, -54.6918, 'rivera-vichadero'),
  L('RV', 'Minas de Corrales', -31.5737, -55.4707, 'rivera-minas-de-corrales'),
  // Rocha
  L('RO', 'Rocha', -34.4833, -54.3333, 'rocha-rocha'),
  L('RO', 'Chuy', -33.6979, -53.4593, 'rocha-chuy'),
  L('RO', 'Castillos', -34.1987, -53.8592, 'rocha-castillos'),
  L('RO', 'Lascano', -33.6723, -54.2065, 'rocha-lascano'),
  L('RO', 'La Paloma', -34.6627, -54.1645, 'rocha-la-paloma'),
  L('RO', 'Cebollatí', -33.267, -53.7942, 'rocha-cebollati'),
  L('RO', 'Dieciocho de Julio', -33.6822, -53.5532, 'rocha-dieciocho-de-julio'),
  L('RO', 'Velázquez', -34.0363, -54.2805, 'rocha-velazquez'),
  // Salto
  L('SA', 'Salto', -31.3833, -57.9667, 'salto-salto'),
  L('SA', 'Villa Constitución', -31.0691, -57.8495, 'salto-villa-constitucion'),
  L('SA', 'Belén', -30.7872, -57.7758, 'salto-belen'),
  // San José
  L('SJ', 'San José de Mayo', -34.3375, -56.7136, 'san-jose-san-jose-de-mayo'),
  L('SJ', 'Ciudad del Plata', -34.7649, -56.3645, 'san-jose-ciudad-del-plata'),
  L('SJ', 'Libertad', -34.6346, -56.6174, 'san-jose-libertad'),
  L('SJ', 'Rodríguez', -34.381, -56.538, 'san-jose-rodriguez'),
  L('SJ', 'Ecilda Paullier', -34.3578, -57.0488, 'san-jose-ecilda-paullier'),
  L('SJ', 'Puntas de Valdéz', -34.5855, -56.701, 'san-jose-puntas-de-valdez'),
  L('SJ', 'Rafael Perazza', -34.5233, -56.7971, 'san-jose-rafael-perazza'),
  // Soriano
  L('SO', 'Mercedes', -33.2524, -58.0305, 'soriano-mercedes'),
  L('SO', 'Dolores', -33.5301, -58.217, 'soriano-dolores'),
  L('SO', 'Cardona', -33.8705, -57.3695, 'soriano-cardona'),
  L('SO', 'José Enrique Rodó', -33.6962, -57.5315, 'soriano-jose-enrique-rodo'),
  L('SO', 'Palmitas', -33.5072, -57.8008, 'soriano-palmitas'),
  L('SO', 'Villa Soriano', -33.3981, -58.3218, 'soriano-villa-soriano'),
  L('SO', 'Santa Catalina', -33.791, -57.4882, 'soriano-santa-catalina'),
  // Tacuarembó
  L('TA', 'Tacuarembó', -31.7169, -55.9811, 'tacuarembo-tacuarembo'),
  L('TA', 'Paso de los Toros', -32.8167, -56.5167, 'tacuarembo-paso-de-los-toros'),
  L('TA', 'Curtina', -32.15, -56.1167, 'tacuarembo-curtina'),
  // Treinta y Tres
  L('TT', 'Treinta y Tres', -33.2333, -54.3833, 'treinta-y-tres-treinta-y-tres'),
  L('TT', 'Vergara', -32.9442, -53.9381, 'treinta-y-tres-vergara'),
  L('TT', 'Santa Clara de Olimar', -32.9225, -54.9445, 'treinta-y-tres-santa-clara-de-olimar'),
  L('TT', 'Villa Sara', -33.2534, -54.4195, 'treinta-y-tres-villa-sara'),
];
