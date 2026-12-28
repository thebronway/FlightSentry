import { AlertPayload, renderAlert } from './alertLayout';

export function formatTestAlert(): AlertPayload {
  return renderAlert({
    subject: 'FlightSentry Test Notification',
    tone: 'info',
    label: 'Test Notification',
    heading: 'This channel is working',
    intro: 'FlightSentry can send alerts here.',
    sections: [],
    actions: [],
  });
}
