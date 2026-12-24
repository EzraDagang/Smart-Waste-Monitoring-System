import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import {
    faArrowUp, faArrowRight, faChartLine, faChartPie, faClockRotateLeft,
    faChevronLeft, faChevronRight, faComment, faListOl, faPlus, faScaleBalanced,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '../context/AuthContext';
import { assistant, assistantError } from '../services/assistantService';
import type { ChatMessage, FilterEdit, History } from '../types/assistant';
import { useSessionStorageState } from '../hooks/useSessionStorageState';
import AssistantReply from '../components/assistant/AssistantReply';
import '../styles/assistant.css';

const suggestions = [
    [faChartLine, 'Trend', 'Show monthly food waste for last year.'],
    [faScaleBalanced, 'Comparison', 'Compare landfill waste this year and last year.'],
    [faListOl, 'Ranking', 'Which five collection areas recorded the most landfill waste last year?'],
    [faChartPie, 'Distribution', 'Show textile recycling by collection area for last year.'],
] as const;

const freshTime = 60_000;
const threadKey = (owner: string, id?: string) => ['assistant', owner, 'thread', id] as const;
type MessagePage = Pick<History, 'messages' | 'nextBeforeTurn'>;

function Welcome({ choose }: { choose: (question: string) => void }) {
    return <div className="wa-welcome">
        <svg className="wa-landscape" viewBox="0 0 240 94" fill="none" aria-hidden="true">
            <circle cx="129" cy="49" r="46" fill="#e1f5e6"/>
            <circle cx="153" cy="27" r="10" fill="#f8cb67"/>
            <path d="M11 81Q58 37 122 68Q180 38 229 81" fill="#abdfb7"/>
            <path d="M80 76V43L107 35V76M108 76V26L137 18V76M138 76V46L161 52V76" fill="#fff" stroke="#237353" strokeWidth="2" strokeLinejoin="round"/>
            <path d="M115 31h15m-15 8h15m-15 8h15m-15 8h15M87 49h13m-13 8h13m46-1h9m-9 7h9" stroke="#539d77" strokeWidth="3"/>
            <path d="M14 82Q58 42 141 82M90 82Q172 43 226 82" fill="#48ad77"/>
            <path d="M122 82Q184 51 222 82" fill="#14774f"/>
            <g stroke="#146747" strokeWidth="2" strokeLinecap="round">
                <path d="M24 83H215M9 83H17M222 83H231M64 62V78M178 51V74"/>
                <path d="M54 55Q63 26 73 55C83 78 44 78 54 55Z" fill="#59bf8d"/>
                <path d="M168 47Q177 20 187 47C197 70 158 70 168 47Z" fill="#32996a"/>
                <path d="M64 55V72M64 64L59 59M178 48V66M178 56L183 51M48 28H60M54 22V34M192 19V27M188 23H196"/>
            </g>
        </svg>
        <h2>AI Waste Data Analysis Assistant</h2>
        <p>Explore Universiti Malaya's waste data through natural language.</p>
        <div className="wa-suggestions">{suggestions.map(([icon, title, question]) =>
            <button key={title} onClick={() => choose(question)}>
                <strong><Icon icon={icon}/> {title}</strong>
                <span>{question}</span>
                <Icon icon={faArrowRight} className="wa-corner"/>
            </button>)}</div>
    </div>;
}

export default function AiAssistant() {
    const { user } = useAuth();
    const owner = user!.id;
    const viewKey = `assistant.view.${owner}`;
    const [view, setView] = useSessionStorageState<{ id: string | null; draft: string }>(viewKey, { id: null, draft: '' });
    const active = view.id ?? undefined;
    const [version, setVersion] = useState(0);
    const [historyOpen, setHistoryOpen] = useSessionStorageState(viewKey + '.mobileOpen', false);
    const [desktopHistoryOpen, setDesktopHistoryOpen] = useSessionStorageState(viewKey + '.desktopOpen', true);
    const desktopHistoryToggle = useRef<HTMLButtonElement>(null);
    const mobileHistoryToggle = useRef<HTMLButtonElement>(null);
    const desktopHeading = useRef<HTMLButtonElement>(null);
    const mobileHeading = useRef<HTMLButtonElement>(null);
    const [busy, setBusy] = useState(false);
    const list = useInfiniteQuery({
        queryKey: ['assistant', owner, 'list'],
        initialPageParam: 0,
        queryFn: ({ pageParam, signal }) => assistant.list(pageParam, signal),
        getNextPageParam: page => page.nextOffset,
        staleTime: freshTime, retry: false,
    });
    function select(id?: string) {
        setHistoryOpen(false);
        setView({ id: id ?? null, draft: '' });
        setVersion(previous => previous + 1);
    }
    const items = list.data?.pages.flatMap(page => page.conversations) ?? [];
    function toggleConversations(desktop: boolean, open: boolean) {
        const toggle = desktop ? desktopHistoryToggle : mobileHistoryToggle;
        const heading = desktop ? desktopHeading : mobileHeading;
        if (desktop) setDesktopHistoryOpen(open);
        else setHistoryOpen(open);
        requestAnimationFrame(() => (open ? heading : toggle).current?.focus());
    }
    return <div className="wa" onKeyDown={event => { if (event.key === 'Escape' && historyOpen) toggleConversations(false, false); }}>
        <section className="wa-main" aria-label="Waste analysis chat">
            <div className="wa-toolbar">
                <span className="wa-source">Approved submissions only</span>
                {!desktopHistoryOpen && <button ref={desktopHistoryToggle} className="wa-link wa-history-toggle-desktop"
                    onClick={() => toggleConversations(true, true)} aria-expanded={false}
                    aria-controls="wa-history"><Icon icon={faChevronLeft}/> Show conversations</button>}
                {!historyOpen && <button ref={mobileHistoryToggle} className="wa-link wa-history-toggle-mobile"
                    onClick={() => toggleConversations(false, true)} aria-expanded={false}
                    aria-controls="wa-history"><Icon icon={faChevronLeft}/> Show conversations</button>}
                <button className="wa-primary" disabled={busy} onClick={() => select()}><Icon icon={faPlus}/> New chat</button>
            </div>
            <Thread key={version} owner={owner} conversationId={active} busy={busy} setBusy={setBusy}
                draft={view.draft} setDraft={draft => setView(previous => ({ ...previous, draft }))}
                saved={id => setView(previous => ({ ...previous, id }))}/>
        </section>
        <aside id="wa-history" className={'wa-history' + (historyOpen ? ' wa-open' : '') + (!desktopHistoryOpen ? ' wa-desktop-closed' : '')} aria-label="Conversation history">
            <h2>
                <button ref={desktopHeading} className="wa-history-close-desktop" aria-expanded={desktopHistoryOpen}
                    aria-controls="wa-history" onClick={() => toggleConversations(true, false)}>
                    <Icon icon={faClockRotateLeft}/> Conversations <Icon icon={faChevronRight}/>
                </button>
                <button ref={mobileHeading} className="wa-history-close-mobile" aria-expanded={historyOpen}
                    aria-controls="wa-history" onClick={() => toggleConversations(false, false)}>
                    <Icon icon={faClockRotateLeft}/> Conversations <Icon icon={faChevronRight}/>
                </button>
            </h2>
            {list.isPending && <p role="status">Loading history…</p>}
            {list.isError && <p role="alert">Could not load conversations. <button className="wa-link" onClick={() => void list.refetch()}>Retry</button></p>}
            {list.isSuccess && !items.length && <p>Your saved conversations will appear here.</p>}
            {items.map(item => <button key={item.id} className="wa-conversation" aria-current={active === item.id}
                disabled={busy} onClick={() => select(item.id)}>
                <Icon icon={faComment}/><span>{item.title}</span>
                <small>{new Date(item.updatedAt).toLocaleDateString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric' })}
                    {' · '}{item.turnCount} {item.turnCount === 1 ? 'question' : 'questions'}</small>
            </button>)}
            {list.hasNextPage && <button className="wa-link" disabled={list.isFetching} onClick={() => void list.fetchNextPage()}>More conversations</button>}
        </aside>
    </div>;
}

interface ThreadProps {
    owner: string;
    conversationId?: string;
    draft: string;
    setDraft: (value: string) => void;
    busy: boolean;
    setBusy: (pending: boolean) => void;
    saved: (id: string) => void;
}
function Thread({ owner, conversationId, draft, setDraft, busy, setBusy, saved }: ThreadProps) {
    const client = useQueryClient();
    const [pending, setPending] = useState('');
    const [error, setError] = useState('');
    const [liveIds, setLiveIds] = useState<string[]>([]);
    const composer = useRef<HTMLTextAreaElement>(null);
    const feed = useRef<HTMLDivElement>(null);
    const history = useInfiniteQuery({
        queryKey: threadKey(owner, conversationId),
        enabled: Boolean(conversationId),
        initialPageParam: null as number | null,
        queryFn: ({ pageParam, signal }): Promise<MessagePage> => assistant.history(conversationId!, pageParam, signal),
        getNextPageParam: page => page.nextBeforeTurn,
        retry: false, staleTime: freshTime,
    });
    const blocked = busy || Boolean(conversationId && !history.data);
    const messages = history.data?.pages.slice().reverse().flatMap(page => page.messages) ?? [];
    const last = messages.at(-1)?.id;

    useEffect(() => {
        const box = feed.current;
        if (box && (last || pending || error)) box.lastElementChild?.scrollIntoView?.({ block: 'start' });
    }, [last, pending, error]);

    function choose(text: string) {
        setDraft(text);
        composer.current?.focus();
    }

    async function submit(question: string, messageId?: string, edit?: FilterEdit) {
        if (blocked || !question.trim()) return;
        setBusy(true);
        setPending(messageId ? 'Running again with current data…' : question);
        setError('');
        if (!messageId) setDraft('');
        try {
            const reply = messageId ? await assistant.rerun(conversationId!, messageId, edit)
                : await assistant.ask(question, conversationId);
            const listKey = ['assistant', owner, 'list'];
            if (!client.getQueryState(listKey)) return;
            const key = threadKey(owner, reply.conversationId);
            await client.cancelQueries({ queryKey: key });
            const turn: ChatMessage[] = [
                { role: 'user', question, id: 'q-' + reply.messageId, turn: reply.turn },
                { role: 'assistant', id: reply.messageId, turn: reply.turn, rerunOf: reply.rerunOf, reply },
            ];
            client.setQueryData<InfiniteData<MessagePage>>(key, previous => {
                const [latest, ...earlier] = previous?.pages ?? [];
                const messages = [...(latest?.messages ?? []).filter(message => message.turn !== reply.turn), ...turn];
                return {
                    pages: [{ messages, nextBeforeTurn: latest ? latest.nextBeforeTurn : reply.turn > 1 ? reply.turn : null }, ...earlier],
                    pageParams: previous?.pageParams ?? [null],
                };
            });
            setLiveIds(ids => [...ids, reply.messageId]);
            saved(reply.conversationId);
            void client.invalidateQueries({ queryKey: listKey });
        } catch (reason) {
            setError(assistantError(reason));
            if (!messageId) setDraft(question);
        } finally {
            setPending('');
            setBusy(false);
        }
    }

    return <>
        <div ref={feed} className="wa-feed" aria-label="Messages" role="log" tabIndex={0}>
            {history.isFetching && <p role="status">Loading messages…</p>}
            {history.isError && <p role="alert">{assistantError(history.error)} <button className="wa-link"
                onClick={() => void (history.isFetchNextPageError ? history.fetchNextPage() : history.refetch())}>Retry</button></p>}
            {history.hasNextPage && <button className="wa-link wa-earlier" disabled={history.isFetching}
                onClick={() => void history.fetchNextPage()}>Load earlier messages</button>}
            {!conversationId && !messages.length && !pending && <Welcome choose={choose}/>}
            {messages.map((message, index) => {
                const previous = messages[index - 1];
                if (message.role === 'user') return <div className="wa-question" key={message.id}>{message.question}</div>;
                return <AssistantReply key={message.id} reply={message.reply} historical={!liveIds.includes(message.id)}
                    rerunOf={message.rerunOf} disabled={blocked} choose={choose}
                    rerun={edit => void submit(previous?.role === 'user' ? previous.question : '', message.id, edit)}/>;
            })}
            {pending && <div><div className="wa-question">{pending}</div><p className="wa-progress" role="status">Analysing approved data…</p></div>}
        </div>
        {error && <div className="wa-error" role="alert">{error} <button className="wa-link" onClick={() => setError('')}>Dismiss</button></div>}
        <form className="wa-compose" onSubmit={event => { event.preventDefault(); void submit(draft.trim()); }}>
            <div>
                <textarea ref={composer} aria-label="Question" maxLength={2000} rows={2} value={draft}
                    placeholder={conversationId ? 'Ask a follow-up question…' : 'Ask about waste data…'}
                    readOnly={blocked} onChange={event => setDraft(event.target.value)}
                    onKeyDown={event => {
                        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                            event.preventDefault();
                            void submit(draft.trim());
                        }
                    }}/>
                <button className="wa-primary" disabled={blocked || !draft.trim()} aria-label="Send question"><Icon icon={faArrowUp}/></button>
            </div>
            <small><span>Enter to send · Shift + Enter for a new line</span><span>{draft.length} / 2,000</span></small>
        </form>
    </>;
}
