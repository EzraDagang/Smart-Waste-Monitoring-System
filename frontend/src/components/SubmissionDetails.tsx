import { useParams, Link } from 'react-router-dom';

export const SubmissionDetails = () => {
    const { id } = useParams();

    // In a real app, you would fetch data using this ID
    const submission = {
        id,
        ptj: 'Library',
        weight: '120kg',
        type: 'Organic',
        date: '2026-06-02'
    };

    return (
        <div className="dashboard-card">
            <h2>Submission Details: {id}</h2>
            <div style={{ marginTop: '1rem' }}>
                <p><strong>PTJ:</strong> {submission.ptj}</p>
                <p><strong>Waste Type:</strong> {submission.type}</p>
                <p><strong>Weight:</strong> {submission.weight}</p>
                <p><strong>Date:</strong> {submission.date}</p>
            </div>
            
            <div style={{ marginTop: '2rem' }}>
                <button className="btn-action btn-approve">Approve</button>
                <button className="btn-action btn-reject">Reject</button>
                <Link to="/approve" className="btn-action">Back to List</Link>
            </div>
        </div>
    );
};
