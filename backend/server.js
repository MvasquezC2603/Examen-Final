const express = require('express');
const cors = require('cors');

const app = express();
const PORT = 3000;

// Middlewares
app.use(cors());
app.use(express.json());

// Lista fija de vehículos
// tipo: 'pesado' | 'fragil' | 'estandar'
const vehiculos = [
  {
    id: 1,
    nombre: 'Camión Pesado 1',
    tipo: 'pesado',
    capacidad: 8000,
    aptoFragil: false,
    autonomia: 400
  },
  {
    id: 2,
    nombre: 'Camión Pesado 2',
    tipo: 'pesado',
    capacidad: 6000,
    aptoFragil: false,
    autonomia: 300
  },
  {
    id: 3,
    nombre: 'Furgoneta Frágil 1',
    tipo: 'fragil',
    capacidad: 2000,
    aptoFragil: true,
    autonomia: 250
  },
  {
    id: 4,
    nombre: 'Furgoneta Estándar 1',
    tipo: 'estandar',
    capacidad: 1500,
    aptoFragil: false,
    autonomia: 180
  },
  {
    id: 5,
    nombre: 'Pickup Estándar 2',
    tipo: 'estandar',
    capacidad: 1200,
    aptoFragil: false,
    autonomia: 220
  }
];

// Lista de pedidos en memoria
let pedidos = [];
let nextPedidoId = 1;

/**
 * POST /pedidos
 * Crea un nuevo pedido
 * body: { direccion, tipoCarga, distancia }
 */
app.post('/pedidos', (req, res) => {
  const { direccion, tipoCarga, distancia } = req.body;

  if (!direccion || !tipoCarga || typeof distancia !== 'number') {
    return res.status(400).json({
      error: 'direccion, tipoCarga y distancia son obligatorios'
    });
  }

  const tiposValidos = ['fragil', 'pesada', 'estandar'];
  if (!tiposValidos.includes(tipoCarga)) {
    return res.status(400).json({
      error: 'tipoCarga debe ser fragil, pesada o estandar'
    });
  }

  const nuevoPedido = {
    id: nextPedidoId++,
    direccion,
    tipoCarga,
    distancia,
    estado: 'pendiente', // pendiente | asignado
    vehiculoAsignadoId: null,
    fechaCreacion: new Date().toISOString()
  };

  pedidos.push(nuevoPedido);

  return res.status(201).json(nuevoPedido);
});

/**
 * GET /pedidos
 * Devuelve todos los pedidos (para listar en frontend)
 */
app.get('/pedidos', (req, res) => {
  res.json(pedidos);
});

/**
 * GET /vehiculos/asignacion
 * Asigna el vehículo más adecuado a un pedido dado
 * Query: ?pedidoId=1
 */
app.get('/vehiculos/asignacion', (req, res) => {
  const pedidoId = parseInt(req.query.pedidoId, 10);

  if (isNaN(pedidoId)) {
    return res.status(400).json({ error: 'pedidoId es requerido como query param' });
  }

  const pedido = pedidos.find(p => p.id === pedidoId);

  if (!pedido) {
    return res.status(404).json({ error: 'Pedido no encontrado' });
  }

  if (pedido.estado === 'asignado') {
    const vehiculoYaAsignado = vehiculos.find(v => v.id === pedido.vehiculoAsignadoId);
    return res.json({
      mensaje: 'Este pedido ya tiene un vehículo asignado',
      pedido,
      vehiculo: vehiculoYaAsignado || null
    });
  }

  // ==========================
  //      REGLA AVANZADA
  // ==========================
  // Si los dos últimos pedidos anteriores fueron de carga pesada,
  // entonces se prohíbe asignar vehículos pesados al siguiente pedido.
  const pedidosOrdenados = [...pedidos].sort((a, b) => a.id - b.id);
  const indicePedidoActual = pedidosOrdenados.findIndex(p => p.id === pedido.id);
  const anteriores = pedidosOrdenados.slice(0, indicePedidoActual);
  const ultimosDos = anteriores.slice(-2);

  const dosUltimosFueronPesados =
    ultimosDos.length === 2 &&
    ultimosDos.every(p => p.tipoCarga === 'pesada');

  // Si se activa la regla:
  if (dosUltimosFueronPesados) {
    // Si el pedido actual es de carga pesada, no se puede asignar nada.
    if (pedido.tipoCarga === 'pesada') {
      return res.status(400).json({
        error:
          'Regla avanzada: los dos últimos pedidos fueron de carga pesada. ' +
          'No se pueden asignar vehículos pesados a este pedido.'
      });
    }
  }

  // ==========================
  //   FILTRO POR TIPO CARGA
  // ==========================
  let candidatos = vehiculos.filter(v => v.autonomia >= pedido.distancia);

  if (pedido.tipoCarga === 'fragil') {
    candidatos = candidatos.filter(v => v.aptoFragil);
  } else if (pedido.tipoCarga === 'pesada') {
    candidatos = candidatos.filter(v => v.tipo === 'pesado');
  } else if (pedido.tipoCarga === 'estandar') {
    // estandar: puede ir en estandar o pesado (si no aplica regla)
    // nada especial aquí
  }

  // Aplicar la restricción extra de la regla avanzada:
  if (dosUltimosFueronPesados) {
    // No permitir vehículos tipo pesado para este pedido
    candidatos = candidatos.filter(v => v.tipo !== 'pesado');
  }

  if (candidatos.length === 0) {
    return res.status(404).json({
      error: 'No hay vehículos disponibles que cumplan las condiciones'
    });
  }

  // Estrategia simple: escoger el vehículo con menor autonomía que aún alcance
  candidatos.sort((a, b) => a.autonomia - b.autonomia);
  const vehiculoSeleccionado = candidatos[0];

  // Actualizamos el pedido
  pedido.estado = 'asignado';
  pedido.vehiculoAsignadoId = vehiculoSeleccionado.id;

  return res.json({
    mensaje: 'Vehículo asignado correctamente',
    pedido,
    vehiculo: vehiculoSeleccionado
  });
});

app.listen(PORT, () => {
  console.log(`Servidor backend escuchando en http://localhost:${PORT}`);
  console.log('Autor: Miguel Antonio Vásquez Cruz - Carné 11762');
});
