import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { EmailListItem, EmailListResponse, GraphResponse } from '@mri/shared';
import { AppContent } from '../../App.tsx';

const makeEmail = (id: string, subject: string, level: EmailListItem['level']): EmailListItem => ({
  id,
  from: 'billing@northgate-suppliers.com',
  subject,
  date: '2026-06-04T11:20:00Z',
  receivedAt: '2026-06-04T11:20:00Z',
  source: 'seed',
  hasAttachments: false,
  status: 'done',
  level,
  tags: [],
});

const emails: EmailListResponse = {
  emails: [
    makeEmail('E-NS4471', 'Invoice #NS-4471 - please note updated payment details', 'high'),
    makeEmail('E-NS4188', 'Invoice #NS-4188 - payment due', 'none'),
  ],
  progress: { total: 2, pending: 0 },
  engine: { provider: 'none', model: null, available: false, note: null },
};

const makeNode = (
  key: string,
  type: GraphResponse['nodes'][number]['type'],
  name: string,
  degree: number,
  emailIds: string[],
): GraphResponse['nodes'][number] => ({
  key,
  type,
  name,
  detail: null,
  emailIds,
  maxLevel: key === 'organization:arcline' ? 'none' : 'high',
  degree,
});

const graph: GraphResponse = {
  companyKey: 'organization:arcline',
  nodes: [
    makeNode('organization:arcline', 'organization', 'Arcline', 1, ['E-NS4471']),
    makeNode('organization:northgate', 'organization', 'Northgate Suppliers Inc', 2, ['E-NS4471', 'E-NS4188']),
    makeNode('account:6621', 'account', 'Account ending 6621', 1, ['E-NS4188']),
    makeNode('account:9902', 'account', 'Account ending 9902', 1, ['E-NS4471']),
    makeNode('account:routing:044000037', 'account', 'Bank routing number 044000037', 2, ['E-NS4471', 'E-NS4188']),
  ],
  edges: [
    { id: 'company', fromKey: 'organization:arcline', type: 'emailed', toKey: 'organization:northgate', assertion: 'stated', labels: [], emailIds: ['E-NS4471'] },
    { id: 'held-old', fromKey: 'account:6621', type: 'held_at', toKey: 'account:routing:044000037', assertion: 'stated', labels: [], emailIds: ['E-NS4188'] },
    { id: 'held-new', fromKey: 'account:9902', type: 'held_at', toKey: 'account:routing:044000037', assertion: 'stated', labels: [], emailIds: ['E-NS4471'] },
  ],
};

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

function LocationText() {
  const location = useLocation();
  return <output data-testid="location-search">{location.search}</output>;
}

function renderApp(initialEntry = '/connections') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationText />
        <AppContent />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockFetch(graphResponse: GraphResponse = graph) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url === '/api/emails') return jsonResponse(emails);
    if (url === '/api/graph') return jsonResponse(graphResponse);
    return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } });
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Connections page', () => {
  it('selects a node in the URL, shows its connections and emails, and Escape clears selection', async () => {
    mockFetch();
    const user = userEvent.setup();
    renderApp();

    const routing = await screen.findByRole('button', {
      name: 'Bank routing number 044000037, account, high risk, 2 connections',
    });
    routing.focus();
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: 'Bank routing number 044000037' })).toBeInTheDocument();
    expect(screen.getByText('Account ending 6621 is held at the bank with Bank routing number 044000037')).toBeInTheDocument();
    expect(screen.getByText('Account ending 9902 is held at the bank with Bank routing number 044000037')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Invoice #NS-4471/ })).toHaveAttribute('href', '/emails/E-NS4471');
    expect(screen.getByRole('link', { name: /Invoice #NS-4188/ })).toHaveAttribute('href', '/emails/E-NS4188');
    expect(screen.getByTestId('location-search')).toHaveTextContent('node=account%3Arouting%3A044000037');

    await user.keyboard('{Escape}');
    expect(await screen.findByRole('heading', { name: 'Entity details' })).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).toBeEmptyDOMElement();
  });

  it('hides the company node and each line connected to it', async () => {
    mockFetch();
    const user = userEvent.setup();
    const { container } = renderApp();

    await screen.findByRole('button', { name: /Arcline, organization/ });
    expect(container.querySelectorAll('line[data-assertion]')).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Hide Arcline' }));

    expect(screen.queryByRole('button', { name: /Arcline, organization/ })).not.toBeInTheDocument();
    expect(container.querySelectorAll('line[data-assertion]')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Show Arcline' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens a selected entity from an email detail URL', async () => {
    mockFetch();
    renderApp('/connections?node=account%3Arouting%3A044000037');

    expect(await screen.findByRole('heading', { name: 'Bank routing number 044000037' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bank routing number 044000037/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('supports keyboard selection in list view', async () => {
    mockFetch();
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole('button', { name: /Bank routing number 044000037/ });

    await user.click(screen.getByRole('button', { name: 'Show as list' }));
    const table = screen.getByRole('table');
    const routingLink = within(table).getByRole('link', { name: 'Bank routing number 044000037' });
    routingLink.focus();
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: 'Bank routing number 044000037' })).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).toHaveTextContent('node=account%3Arouting%3A044000037');
  });

  it('shows an empty graph state', async () => {
    mockFetch({ companyKey: null, nodes: [], edges: [] });
    renderApp();

    expect(await screen.findByText('No connections yet. Add an email to build the graph.')).toBeInTheDocument();
  });

  it('shows a recoverable error state when the graph request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input) === '/api/emails') return jsonResponse(emails);
      throw new TypeError('Failed to fetch');
    });
    renderApp();

    expect(
      await screen.findByText('Cannot reach the server. Check that it is running, then try again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows a loading state while the graph request is pending', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input) === '/api/emails') return jsonResponse(emails);
      return new Promise<Response>(() => undefined);
    });
    renderApp();

    expect(await screen.findByText('Loading connections…')).toBeInTheDocument();
  });
});
