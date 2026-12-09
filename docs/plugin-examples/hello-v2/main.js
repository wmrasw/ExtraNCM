plugin.onLoad(function (ctx) {
  ctx.logger.info('hello v2', ctx.target);
  ctx.storage.set('loaded', true);
  ctx.dispose(function () {
    ctx.logger.info('bye');
  });
});
