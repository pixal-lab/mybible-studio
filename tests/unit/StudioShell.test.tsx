import i18n from '@/infrastructure/i18n/i18n';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/app/App';

describe('App shell & i18n', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });

  it('renders in Spanish and switches dynamically to English', async () => {
    render(<App />);

    expect(await screen.findByText('Base lista para MyBible Studio')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');

    const enButton = screen.getByRole('button', { name: 'en' });
    fireEvent.click(enButton);

    expect(await screen.findByText('MyBible Studio foundation ready')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });
});
