// Search text is matched literally, so a phone number like +961... works.
function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseListQuery(
  query,
  { searchableFields = [], defaultSort = '-createdAt', maxLimit = 100 } = {}
) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const sort = query.sort ? String(query.sort).split(',').join(' ') : defaultSort;

  let searchFilter = {};
  if (query.search && searchableFields.length > 0) {
    const re = new RegExp(escapeRegExp(String(query.search).trim().slice(0, 100)), 'i');
    searchFilter = { $or: searchableFields.map((field) => ({ [field]: re })) };
  }

  return { page, limit, skip, sort, searchFilter };
}

function buildMeta({ page, limit, total }) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

module.exports = { parseListQuery, buildMeta, escapeRegExp };
