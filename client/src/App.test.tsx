import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EmailDetail, EmailListItem, EmailListResponse } from '@mri/shared';
import { AppContent } from './App.tsx';

const makeListItem = (overrides: Partial<EmailListItem> = {}): EmailListItem => ({
  id: 'E1',
  from: 'billing@northgate-suppliers.com',
  subject: 'Invoice #NS-4471',
  date: '2026-06-04T11:20:00Z',
  receivedAt: '2026-06-04T11:20:00Z',
  source: 'seed',
  hasAttachments: false,
  status: 'done',
  level: 'high',
  tags: ['payment-change'],
  ...overrides,
});

const makeDetail = (overrides: Partial<EmailDetail> = {}): EmailDetail => ({
  email: {
    id: 'E1',
    source: 'seed',
    from: 'billing@northgate-suppliers.com',
    to: ['accounts-payable@arcline.com'],
    date: '2026-06-04T11:20:00Z',
    subject: 'Invoice #NS-4471',
    body: 'Please use the new account details.',
    attachments: [],
    receivedAt: '2026-06-04T11:20:00Z',
  },
  status: 'done',
  error: null,
  analysis: {
    emailId: 'E1',
    completedAt: '2026-06-04T11:21:00Z',
    extraction: {
      emailId: 'E1',
      sender: 'billing@northgate-suppliers.com',
      recipients: ['accounts-payable@arcline.com'],
      date: '2026-06-04T11:20:00Z',
      subject: 'Invoice #NS-4471',
      summary: 'Payment change request.',
      asks: [],
      facts: [],
      people: [],
      organizations: [],
      locations: [],
      notablePassages: [
        { quote: 'Please use the new account details.', why: 'Bank details have changed' },
      ],
      attachmentSummaries: [],
      signals: [],
    },
    assessment: {
      level: 'high',
      rationale: 'Payment details changed.',
      tags: ['payment-change'],
      evidence: [],
      raisedFrom: null,
      entities: [],
      relationships: [],
    },
    stages: [
      {
        stage: 'extraction',
        engine: 'llm',
        model: 'gpt-oss-120b',
        attempts: 1,
        durationMs: 120,
        fallbackReason: null,
        warnings: [],
      },
      {
        stage: 'risk',
        engine: 'llm',
        model: 'gpt-oss-120b',
        attempts: 1,
        durationMs: 110,
        fallbackReason: null,
        warnings: [],
      },
    ],
  },
  ...overrides,
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

function renderApp(initialEntries: string[] = ['/']) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>
        <AppContent />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Mail Risk Intelligence UI', () => {
  it('filters by risk level and searches sender and subject', async () => {
    const list: EmailListResponse = {
      emails: [
        makeListItem({ id: 'E1', from: 'billing@northgate.example', subject: 'Invoice #4471', level: 'high' }),
        makeListItem({ id: 'E2', from: 'hr@arcline.example', subject: 'Holiday schedule', level: 'none', tags: [] }),
        makeListItem({ id: 'E3', from: 'tips@proton.example', subject: 'Voucher question', level: 'low', tags: [] }),
      ],
      progress: { total: 3, pending: 0 },
      engine: { provider: 'none', model: null, available: false, note: 'AI is turned off.' },
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/emails') return jsonResponse(list);
      if (url.startsWith('/api/emails/')) return jsonResponse(makeDetail());
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });

    const user = userEvent.setup();
    renderApp(['/']);

    const inbox = screen.getByRole('region', { name: 'Inbox' });
    await within(inbox).findByText('Invoice #4471');

    await user.click(within(inbox).getByRole('button', { name: 'None 1' }));
    expect(within(inbox).getByText('Holiday schedule')).toBeInTheDocument();
    expect(within(inbox).queryByText('Invoice #4471')).not.toBeInTheDocument();

    await user.click(within(inbox).getByRole('button', { name: 'All 3' }));
    const search = within(inbox).getByRole('searchbox', { name: 'Search sender or subject' });
    await user.type(search, 'voucher');
    expect(within(inbox).getByText('Voucher question')).toBeInTheDocument();
    expect(within(inbox).queryByText('Holiday schedule')).not.toBeInTheDocument();

    await user.click(within(inbox).getByRole('button', { name: 'High 1' }));
    expect(within(inbox).getByText('No emails match "voucher" with high risk.')).toBeInTheDocument();

    await user.click(within(inbox).getByRole('button', { name: 'Clear filters' }));
    expect(within(inbox).getByText('Invoice #4471')).toBeInTheDocument();
  });

  it('shows "Analyzing" for a pending email', async () => {
    const list: EmailListResponse = {
      emails: [
        makeListItem({ id: 'E-pending', status: 'queued', level: null, subject: 'New upload', tags: [] }),
      ],
      progress: { total: 1, pending: 1 },
      engine: { provider: 'none', model: null, available: false, note: null },
    };

    const pendingDetail = makeDetail({
      status: 'queued',
      analysis: null,
      email: {
        id: 'E-pending',
        source: 'paste',
        from: 'sender@example.com',
        to: [],
        date: null,
        subject: 'New upload',
        body: 'Waiting for analysis.',
        attachments: [],
        receivedAt: '2026-06-04T11:20:00Z',
      },
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/emails') return jsonResponse(list);
      if (url === '/api/emails/E-pending') return jsonResponse(pendingDetail);
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });

    renderApp(['/emails/E-pending']);

    expect(await screen.findByText('Analyzing')).toBeInTheDocument();
    expect(await screen.findByText('This email is being analyzed. The original is below.')).toBeInTheDocument();
    expect(screen.getByText('Analyzing 1 of 1 emails. You can open any email now.')).toBeInTheDocument();
  });

  it('shows the fallback reason for a degraded email', async () => {
    const list: EmailListResponse = {
      emails: [makeListItem({ id: 'E-deg', status: 'degraded' })],
      progress: { total: 1, pending: 0 },
      engine: { provider: 'groq', model: 'gpt-oss-120b', available: false, note: null },
    };

    const degradedDetail = makeDetail({
      status: 'degraded',
      analysis: {
        ...makeDetail().analysis!,
        stages: [
          {
            stage: 'extraction',
            engine: 'rules',
            model: null,
            attempts: 1,
            durationMs: 10,
            fallbackReason: 'The AI model did not answer in time',
            warnings: [],
          },
          {
            stage: 'risk',
            engine: 'rules',
            model: null,
            attempts: 1,
            durationMs: 10,
            fallbackReason: 'The AI model did not answer in time',
            warnings: [],
          },
        ],
      },
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/emails') return jsonResponse(list);
      if (url === '/api/emails/E-deg') return jsonResponse(degradedDetail);
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });

    renderApp(['/emails/E-deg']);

    expect(
      await screen.findByText(
        'The AI model did not answer in time, so built-in rules judged the risk. Check this one yourself or analyze it again.',
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Analyze again' }).length).toBeGreaterThan(0);
  });

  it('renders highlighted hostile email text as plain text with no HTML elements injected', async () => {
    const hostileQuote = '<img src=x onerror="alert(1)"><script>window.__xss=1</script>';
    const list: EmailListResponse = {
      emails: [makeListItem({ id: 'E-xss' })],
      progress: { total: 1, pending: 0 },
      engine: { provider: 'none', model: null, available: false, note: null },
    };
    const hostileDetail = makeDetail({
      email: {
        ...makeDetail().email,
        id: 'E-xss',
        body: `Before ${hostileQuote} after`,
      },
      analysis: {
        ...makeDetail().analysis!,
        extraction: {
          ...makeDetail().analysis!.extraction,
          notablePassages: [{ quote: hostileQuote, why: 'Suspicious payload' }],
        },
      },
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/emails') return jsonResponse(list);
      if (url === '/api/emails/E-xss') return jsonResponse(hostileDetail);
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });

    const { container } = renderApp(['/emails/E-xss']);
    const mark = await waitFor(() => {
      const el = container.querySelector('mark');
      expect(el).not.toBeNull();
      return el!;
    });

    expect(mark.textContent).toContain(hostileQuote);
    expect(mark.querySelector('img')).toBeNull();
    expect(mark.querySelector('script')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });

  it('keeps dialog input after a server error', async () => {
    const list: EmailListResponse = {
      emails: [],
      progress: { total: 0, pending: 0 },
      engine: { provider: 'none', model: null, available: false, note: null },
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === '/api/emails' && init?.method === 'POST') {
        return jsonResponse(
          { error: { code: 'NO_TEXT_FOUND', message: 'There is no readable text.' } },
          422,
        );
      }
      if (url === '/api/emails') return jsonResponse(list);
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });

    const user = userEvent.setup();
    renderApp(['/']);

    await screen.findByText(/The mailbox is empty/);
    await user.click(screen.getAllByRole('button', { name: 'Add email' })[0]!);

    const dialog = screen.getByRole('dialog');
    const textarea = within(dialog).getByLabelText('Paste the email');
    const sample = 'Subject: Hello\n\nKeep this text.';
    await user.type(textarea, sample);
    await user.click(within(dialog).getByRole('button', { name: 'Add email' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('There is no readable text.');
    expect(textarea).toHaveValue(sample);
  });

  it('offers "Try again" when the server cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    renderApp(['/']);

    expect(
      await screen.findByText('Cannot reach the server. Check that it is running, then try again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('supports keyboard use for the skip link, inbox filters, and add-email dialog', async () => {
    const list: EmailListResponse = {
      emails: [
        makeListItem({ id: 'E1', subject: 'Invoice #4471', level: 'high' }),
        makeListItem({ id: 'E2', subject: 'Holiday schedule', level: 'none', tags: [] }),
      ],
      progress: { total: 2, pending: 0 },
      engine: { provider: 'none', model: null, available: false, note: null },
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/emails') return jsonResponse(list);
      if (url.startsWith('/api/emails/')) return jsonResponse(makeDetail());
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });

    const user = userEvent.setup();
    renderApp(['/']);
    await screen.findByText('Invoice #4471');

    const skipLink = screen.getByRole('link', { name: 'Skip to content' });
    skipLink.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');

    const filter = screen.getByRole('button', { name: 'None 1' });
    filter.focus();
    await user.keyboard('{Enter}');
    expect(filter).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Holiday schedule')).toBeInTheDocument();

    const addButton = screen.getByRole('button', { name: 'Add email' });
    addButton.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(addButton).toHaveFocus());
  });

  it('lets a keyboard user activate a margin note and focuses the email heading after load', async () => {
    const list: EmailListResponse = {
      emails: [makeListItem({ id: 'E1' })],
      progress: { total: 1, pending: 0 },
      engine: { provider: 'none', model: null, available: false, note: null },
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/emails') return jsonResponse(list);
      if (url === '/api/emails/E1') return jsonResponse(makeDetail());
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });

    const originalDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });

    try {
      const user = userEvent.setup();
      renderApp(['/emails/E1']);

      const heading = await screen.findByRole('heading', { name: 'Invoice #NS-4471' });
      await waitFor(() => expect(heading).toHaveFocus());
      const note = screen.getByRole('button', { name: /Bank details have changed/ });
      note.focus();
      await user.keyboard('{Enter}');

      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'center' });
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalDescriptor);
      } else {
        Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
          configurable: true,
          value: undefined,
        });
      }
      if (originalMatchMedia) {
        Object.defineProperty(window, 'matchMedia', originalMatchMedia);
      } else {
        Object.defineProperty(window, 'matchMedia', {
          configurable: true,
          value: undefined,
        });
      }
    }
  });

  it('renders Hebrew and English email text with automatic reading direction', async () => {
    const hebrewBody = 'שלום, החשבונית מבקשת תשלום עבור Invoice #NS-4471 לחשבון 044000037.';
    const list: EmailListResponse = {
      emails: [makeListItem({ id: 'E-hebrew', subject: 'Invoice #NS-4471' })],
      progress: { total: 1, pending: 0 },
      engine: { provider: 'none', model: null, available: false, note: null },
    };
    const hebrewDetail = makeDetail({
      email: { ...makeDetail().email, id: 'E-hebrew', subject: 'Invoice #NS-4471', body: hebrewBody },
      analysis: {
        ...makeDetail().analysis!,
        emailId: 'E-hebrew',
        extraction: { ...makeDetail().analysis!.extraction, emailId: 'E-hebrew', notablePassages: [] },
      },
    });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/emails') return jsonResponse(list);
      if (url === '/api/emails/E-hebrew') return jsonResponse(hebrewDetail);
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, 404);
    });

    renderApp(['/emails/E-hebrew']);

    const text = await screen.findByText(hebrewBody);
    expect(text.closest('p')).toHaveAttribute('dir', 'auto');
  });
});
