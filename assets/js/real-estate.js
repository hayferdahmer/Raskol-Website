(() => {
  const grid = document.getElementById('re-grid');
  if (!grid) return;

  const search = document.getElementById('re-search');
  const category = document.getElementById('re-category');
  const status = document.getElementById('re-status');
  const count = document.getElementById('re-count');
  const reset = document.getElementById('re-reset');
  let properties = [];

  const labels = { free: 'Свободно', occupied: 'Занято', 'for-sale': 'На продаже' };
  const safe = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  function render() {
    const query = search.value.trim().toLocaleLowerCase('ru');
    const selectedCategory = category.value;
    const selectedStatus = status.value;
    const visible = properties.filter((item) => {
      const text = [item.title, item.description, item.categoryLabel].join(' ').toLocaleLowerCase('ru');
      return (!query || text.includes(query))
        && (!selectedCategory || item.category === selectedCategory)
        && (!selectedStatus || item.status === selectedStatus);
    });

    count.textContent = visible.length
      ? `Показано: ${visible.length} из ${properties.length}`
      : 'Объекты не найдены';

    if (!visible.length) {
      grid.innerHTML = '<div class="re-empty"><span class="re-empty-mark">✧</span><h3>Ничего не найдено</h3><p>Измени параметры поиска или сбрось фильтры.</p></div>';
      return;
    }

    grid.innerHTML = visible.map((item) => {
      const price = item.status === 'for-sale' && Number.isFinite(item.salePrice)
        ? `<span class="re-price">${safe(item.salePriceLabel || item.salePrice)}</span>`
        : '<span>Цена не публикуется</span>';
      const validCover = typeof item.cover === 'string' && /^assets\/real-estate\/[a-z0-9-]+\/[a-zA-Z0-9._-]+$/.test(item.cover);
      const validMapUrl = typeof item.mapUrl === 'string' && /^https:\/\//i.test(item.mapUrl);
      const image = validCover
        ? `<img src="../${safe(item.cover)}" alt="${safe(item.coverAlt || item.title)}" loading="lazy">`
        : '<div class="re-image-placeholder" aria-hidden="true">✧</div>';
      return `<article class="re-card">
        <div class="re-card-image">${image}<span class="re-status" data-status="${safe(item.status)}">${safe(labels[item.status] || 'Статус неизвестен')}</span></div>
        <div class="re-card-body">
          <div class="re-card-top"><div><h3>${safe(item.title)}</h3><div class="re-category">${safe(item.categoryLabel || 'Недвижимость')}</div></div></div>
          <p class="re-description">${safe(item.description || 'Описание объекта готовится.')}</p>
          <div class="re-card-foot"><span>${price}</span>${validMapUrl ? `<a class="re-card-link" href="${safe(item.mapUrl)}" target="_blank" rel="noopener noreferrer">На карте ↗</a>` : '<span>Карта готовится</span>'}</div>
        </div>
      </article>`;
    }).join('');
  }

  function showUnavailable(message) {
    count.textContent = 'Каталог пока не опубликован';
    grid.innerHTML = `<div class="re-empty"><span class="re-empty-mark">✧</span><h3>Реестр Драгоса готовится</h3><p>${safe(message)}</p></div>`;
  }

  fetch('../data/real-estate/catalog.json', { cache: 'no-store' })
    .then((response) => {
      if (!response.ok) throw new Error('catalog-unavailable');
      return response.json();
    })
    .then((data) => {
      if (!data || data.schemaVersion !== 1 || !Array.isArray(data.properties)) {
        throw new Error('catalog-invalid');
      }
      properties = data.properties.filter((item) =>
        item && item.published === true &&
        typeof item.publicId === 'string' &&
        typeof item.title === 'string' &&
        ['free', 'occupied', 'for-sale'].includes(item.status)
      );
      const categories = [...new Map(properties
        .filter((item) => item.category && item.categoryLabel)
        .map((item) => [item.category, item.categoryLabel])).entries()];
      categories.forEach(([value, label]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        category.append(option);
      });
      render();
    })
    .catch(() => showUnavailable('Публичные данные появятся после подключения игрового API и публикации проверенных карточек. Сейчас каталог не содержит демонстрационных или вымышленных объектов.'));

  [search, category, status].forEach((control) => control.addEventListener('input', render));
  reset.addEventListener('click', () => {
    search.value = '';
    category.value = '';
    status.value = '';
    render();
    search.focus();
  });
})();