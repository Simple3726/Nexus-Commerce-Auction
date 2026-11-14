import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import { AuctionCertificateCard } from './AuctionCertificateCard';

describe('AuctionCertificateCard', () => {
  it('shows an empty state instead of fake static data when there is no certificate', () => {
    render(<AuctionCertificateCard certificate={null} />);

    expect(screen.getByText('Chưa có chứng chỉ kiểm định')).toBeInTheDocument();
    expect(screen.queryByText('NX-CERT')).not.toBeInTheDocument();
    expect(screen.queryByText(/Đạt chuẩn kiểm định/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xem báo cáo kiểm định/i })).not.toBeInTheDocument();
  });

  it('renders the real certificate fields and opens the report modal', async () => {
    const user = userEvent.setup();
    render(
      <AuctionCertificateCard
        certificate={{
          title: 'Báo cáo kiểm định Aether',
          statusBadge: 'Đạt chuẩn',
          certificateCode: 'NX-2026-0042',
          inspector: 'Nguyễn Văn Kiểm',
          inspectorRole: 'Giám định viên',
          inspectionDate: '2026-10-01',
          summary: 'Máy nguyên bản, chưa qua sửa chữa.',
          accuracy: '+2 giây/ngày',
          findings: [{ label: 'Dây đeo', value: 'Còn nguyên bản' }],
          reportUrl: 'https://cdn.nexus.io/cert.pdf',
        }}
      />
    );

    expect(screen.getByText('Báo cáo kiểm định Aether')).toBeInTheDocument();
    expect(screen.getByText('Đạt chuẩn')).toBeInTheDocument();
    expect(screen.getAllByText('NX-2026-0042').length).toBeGreaterThan(0);
    expect(screen.getByText('Nguyễn Văn Kiểm')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Xem báo cáo kiểm định/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('+2 giây/ngày');
    expect(dialog).toHaveTextContent('Dây đeo');
    expect(dialog).toHaveTextContent('Còn nguyên bản');
    expect(dialog).toHaveTextContent('Máy nguyên bản, chưa qua sửa chữa.');
    expect(dialog).not.toHaveTextContent('Biên độ dao động');
    expect(screen.getByRole('link', { name: /Mở báo cáo gốc/i })).toHaveAttribute(
      'href',
      'https://cdn.nexus.io/cert.pdf'
    );
  });
});

