export interface PrintPage {
  src: string;
  label: string;
}

export async function openPrintDialog(pages: readonly PrintPage[], filename: string): Promise<void> {
  if (!pages.length) throw new Error('Dokument k tisku nemá žádné stránky.');
  if (document.querySelector('.cenotvor-print-pages')) throw new Error('Tisk už je otevřený.');

  const container = document.createElement('div');
  container.className = 'cenotvor-print-pages';
  const images = pages.map(page => {
    const image = document.createElement('img');
    image.alt = page.label;
    image.src = page.src;
    container.append(image);
    return image;
  });
  const originalTitle = document.title;
  const cleanup = () => {
    window.removeEventListener('afterprint', cleanup);
    container.remove();
    document.title = originalTitle;
  };

  document.body.append(container);
  try {
    await Promise.all(images.map(image => image.decode()));
    document.title = filename.replace(/\.pdf$/i, '');
    window.addEventListener('afterprint', cleanup, { once: true });
    window.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}
