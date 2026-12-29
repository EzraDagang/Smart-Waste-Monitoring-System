import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faRotateRight, faSeedling } from '@fortawesome/free-solid-svg-icons';
import { tools, type Reply, type FilterEdit } from '../../types/assistant';
import { timestamp } from './format';
import AnalysisDetails from './AnalysisDetails';
import Visualisation from './Visualisation';

export default function AssistantReply({ reply, historical, rerunOf, rerun, choose, disabled }: {
    reply: Reply; historical: boolean; rerunOf: string | null; disabled: boolean;
    rerun: (edit?: FilterEdit) => void; choose: (question: string) => void;
}) {
    return <article className="wa-answer" aria-label="Assistant response">
        <div className="wa-byline"><Icon icon={faSeedling}/><strong>AI Assistant</strong>
            <small>{historical && 'Saved answer · '}{timestamp(reply.generatedAt)}</small>
            {rerunOf && <small>{reply.edited ? 'Edited filters' : 'Rerun'}</small>}
        </div>
        {'analyses' in reply ? <>
            {reply.analyses.map((analysis, index) => <section className="wa-analysis" key={index}>
                <h3>{tools[analysis.name]}{analysis.result.status === 'NO_DATA' && ' · No data'}</h3>
                <p>{analysis.message}</p>
                {!!analysis.warnings.length && <ul className="wa-warnings">
                    {analysis.warnings.map((warning, i) => <li key={i}>{warning}</li>)}
                </ul>}
                <Visualisation analysis={analysis}/>
                <AnalysisDetails index={index} analysis={analysis} rerun={rerun} disabled={disabled}/>
            </section>)}
            <div className="wa-actions">
                <button className="wa-link" onClick={() => rerun()} disabled={disabled}>
                    <Icon icon={faRotateRight}/> Rerun with current data</button>
                <small>Interpreted by {reply.model}</small>
            </div>
        </> : <>
            <p>{reply.message}</p>
            {reply.status === 'CLARIFICATION_REQUIRED' && reply.matches?.map(match =>
                <button className="wa-choice" disabled={disabled} key={match} onClick={() => choose(match)}>{match}</button>)}
        </>}
    </article>;
}
