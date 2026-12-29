begin;

-- Access only through the staff API. The owner is the same account checked by isStaff.
create table public.ai_conversations (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references public.user_roles(id) on delete cascade,
    title text not null check (char_length(title) between 1 and 100),
    turn_count integer not null check (turn_count > 0),
    context jsonb check (context is null or jsonb_typeof(context) = 'object'),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index ai_conversations_recent on public.ai_conversations(owner_id, updated_at desc, id desc);

-- The reply is the original typed API snapshot, including model, status, calls, results
-- and coverage. Keep rerun links inside the same conversation.
create table public.ai_messages (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
    turn integer not null check (turn > 0),
    role text not null check (role in ('user', 'assistant')),
    question text,
    reply jsonb,
    rerun_of uuid,
    created_at timestamptz not null default now(),
    unique (conversation_id, turn, role),
    unique (conversation_id, id),
    foreign key (conversation_id, rerun_of) references public.ai_messages(conversation_id, id),
    check (
        (role = 'user' and question is not null and char_length(question) between 1 and 2000
            and reply is null and rerun_of is null)
        or (role = 'assistant' and question is null and reply is not null
            and jsonb_typeof(reply) = 'object' and reply->>'status' is not null
            and reply->>'status' in ('SUCCESS','NO_DATA','CLARIFICATION_REQUIRED','UNSUPPORTED'))
    )
);

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
revoke all on public.ai_conversations, public.ai_messages from public, anon, authenticated;
commit;
