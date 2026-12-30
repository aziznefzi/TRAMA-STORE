export function createOrdersController({ orderService }) {
  async function create(req, res, next) {
    try {
      const order = await orderService.createGuestOrder(req.body, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(201).json({ ok: true, data: { order } })
    } catch (err) {
      return next(err)
    }
  }

  async function list(req, res, next) {
    try {
      const orders = await orderService.listOrders({
        status: req.query.status,
        limit: req.query.limit,
      })
      return res.status(200).json({ ok: true, data: { orders } })
    } catch (err) {
      return next(err)
    }
  }

  async function accept(req, res, next) {
    try {
      const order = await orderService.acceptOrder(req.params.id, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: { order } })
    } catch (err) {
      return next(err)
    }
  }

  async function updateStatus(req, res, next) {
    try {
      const order = await orderService.updateOrderStatus(req.params.id, req.body.status, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: { order } })
    } catch (err) {
      return next(err)
    }
  }

  async function remove(req, res, next) {
    try {
      const result = await orderService.deleteOrder(req.params.id, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: result })
    } catch (err) {
      return next(err)
    }
  }

  return Object.freeze({
    create,
    list,
    accept,
    updateStatus,
    remove,
  })
}
