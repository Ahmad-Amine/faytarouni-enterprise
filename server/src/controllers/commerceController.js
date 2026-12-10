const createCrudController = require('./crudControllerFactory');
const { taxRepository, locationRepository } = require('../repositories');

exports.taxAdmin = createCrudController(taxRepository, { entityName: 'Tax', searchableFields: ['name'] });
exports.locationAdmin = createCrudController(locationRepository, {
  entityName: 'Location',
  searchableFields: ['name', 'address'],
});
