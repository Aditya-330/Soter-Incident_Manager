import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { createIncidentWithFanout } from '../lib/domain';

export default function TriggerIncidentPage() {
  const { user, companyId } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [services, setServices] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    api
      .get('services', { companyId })
      .then((list) => setServices(Array.isArray(list) ? list : []))
      .catch(() => setServices([]));
  }, [companyId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !severity || !serviceId) {
      showToast('All fields are required.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await createIncidentWithFanout({
        title: title.trim(),
        serviceId,
        severity,
        description: description.trim(),
        companyId,
        currentUser: user,
      });
      showToast('Incident reported successfully!', 'success');
      setTimeout(() => {
        navigate('/dashboard');
      }, 1200);
    } catch (err) {
      showToast(`Error creating incident: ${err.message}`, 'error');
      setSubmitting(false);
    }
  };

  return (
    <AppShell bannerLabel="Report Incident">
      <div className="mb-6">
        <h1 className="text-[1.65rem] font-extrabold text-[#111111] mb-0.5">Report an Incident</h1>
        <p className="text-[0.8125rem] text-zinc-500">
          Manually report an issue that automated checks may not have caught.
        </p>
      </div>

      <div className="max-w-[640px]">
        <div className="bg-white border border-black/10 rounded-2xl p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5" htmlFor="incident-title">
                Incident Title
              </label>
              <input
                id="incident-title"
                type="text"
                required
                placeholder="e.g. Payment API returning 503 errors"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5" htmlFor="incident-description">
                Description
              </label>
              <textarea
                id="incident-description"
                rows={4}
                required
                placeholder="Describe the issue, symptoms, and any relevant context..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5" htmlFor="incident-severity">
                  Severity
                </label>
                <select
                  id="incident-severity"
                  required
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                >
                  <option value="">-- Select severity --</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div>
                <label className="block text-[0.8125rem] font-medium text-[#111111] mb-1.5" htmlFor="incident-service">
                  Target Service
                </label>
                <select
                  id="incident-service"
                  required
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#f7f7f8] border border-black/10 rounded-xl text-sm text-[#111111] focus:outline-none focus:border-[#111111] focus:bg-white"
                >
                  <option value="">-- Select a service --</option>
                  {services.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-[#111111] text-white py-3 text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer mt-2"
            >
              {submitting ? 'Creating incident...' : 'Submit Incident Report'}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
