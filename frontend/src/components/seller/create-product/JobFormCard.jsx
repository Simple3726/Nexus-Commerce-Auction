import Icon from '../../common/Icon'

export default function JobFormCard({ formData, onChange }) {
  const job = formData.job_details || {
    company_name: '',
    salary_range: '$2,500 - $4,000 / month',
    salary_period: 'Monthly',
    education_level: "Bachelor's Degree or Higher",
    experience_level: '1 - 2 years of experience',
    job_type: 'Full-time',
    vacancies: '02 positions',
    gender_requirement: 'No preference',
    age_requirement: '22 - 35 years old',
    deadline: '',
    industry: 'Information Technology / Software',
    work_address: '',
    work_time: 'Mon - Fri (08:30 - 17:30)',
    contact_name: 'Talent Acquisition Team',
    contact_phone: '+84 988 776 655',
    contact_email: 'careers@example.com',
  }

  const updateJob = (field, val) => {
    onChange('job_details', {
      ...job,
      [field]: val,
    })
  }

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
            <Icon name="work" className="size-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#222222]">
              Job &amp; Compensation Details
            </h2>
            <p className="text-[11px] text-[#777777]">
              Specify salary package, candidate requirements, and work arrangements
            </p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
          Careers &amp; Recruitment
        </span>
      </div>

      {/* Row 1: Company Name & Industry */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Company / Employer Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={job.company_name}
            onChange={(e) => updateJob('company_name', e.target.value)}
            placeholder="e.g., NEXUS ENTERPRISE GROUP INC."
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Industry / Sector
          </label>
          <select
            value={job.industry}
            onChange={(e) => updateJob('industry', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>Information Technology / Software</option>
            <option>Sales &amp; Business Development</option>
            <option>Marketing &amp; Communications</option>
            <option>Administration &amp; Human Resources</option>
            <option>Customer Success &amp; Operations</option>
            <option>Logistics &amp; Supply Chain</option>
          </select>
        </div>
      </div>

      {/* Row 2: Salary Range & Payment Period */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Salary Range / Compensation <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={job.salary_range}
            onChange={(e) => updateJob('salary_range', e.target.value)}
            placeholder="e.g., $2,500 - $4,000 / month or Negotiable"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none font-semibold text-orange-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Payment Frequency
          </label>
          <select
            value={job.salary_period}
            onChange={(e) => updateJob('salary_period', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>Monthly</option>
            <option>Hourly</option>
            <option>Weekly</option>
            <option>Project-based</option>
            <option>Base Salary + Commission</option>
          </select>
        </div>
      </div>

      {/* Row 3: Education, Experience, Employment Type */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Education Level
          </label>
          <select
            value={job.education_level}
            onChange={(e) => updateJob('education_level', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>No requirement</option>
            <option>High School Diploma</option>
            <option>Associate / Vocational Degree</option>
            <option>Bachelor&apos;s Degree or Higher</option>
            <option>Master&apos;s Degree / Doctorate</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Experience Requirement
          </label>
          <select
            value={job.experience_level}
            onChange={(e) => updateJob('experience_level', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>No experience required</option>
            <option>Less than 1 year</option>
            <option>1 - 2 years of experience</option>
            <option>3 - 5 years of experience</option>
            <option>5+ years of experience</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Employment Type
          </label>
          <select
            value={job.job_type}
            onChange={(e) => updateJob('job_type', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] bg-white focus:border-[#1976D2] outline-none"
          >
            <option>Full-time</option>
            <option>Part-time</option>
            <option>Internship</option>
            <option>Remote / Hybrid</option>
          </select>
        </div>
      </div>

      {/* Row 4: Vacancies, Age, Deadline */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Number of Vacancies
          </label>
          <input
            type="text"
            value={job.vacancies}
            onChange={(e) => updateJob('vacancies', e.target.value)}
            placeholder="e.g., 02 positions"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Age Requirement
          </label>
          <input
            type="text"
            value={job.age_requirement}
            onChange={(e) => updateJob('age_requirement', e.target.value)}
            placeholder="e.g., 22 - 35 years old"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Application Deadline
          </label>
          <input
            type="date"
            value={job.deadline}
            onChange={(e) => updateJob('deadline', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>
      </div>

      {/* Row 5: Work Address & Schedule */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Office Location / Interview Address <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Icon
              name="location_on"
              className="size-4 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={job.work_address}
              onChange={(e) => updateJob('work_address', e.target.value)}
              placeholder="Building, street, ward, district, city..."
              className="w-full text-xs pl-9 pr-3 py-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#333333] mb-1">
            Working Hours
          </label>
          <input
            type="text"
            value={job.work_time}
            onChange={(e) => updateJob('work_time', e.target.value)}
            placeholder="e.g., Mon - Fri (08:30 - 17:30)"
            className="w-full text-xs p-2.5 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
          />
        </div>
      </div>

      {/* Row 6: Recruiter Contact Info */}
      <div className="pt-3 border-t border-[#E5E2DA] space-y-3">
        <div className="text-xs font-bold text-[#222222]">
          Recruitment &amp; Application Contact:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Recruiter / Contact Name:
            </label>
            <input
              type="text"
              value={job.contact_name}
              onChange={(e) => updateJob('contact_name', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Contact Phone Number:
            </label>
            <input
              type="tel"
              value={job.contact_phone}
              onChange={(e) => updateJob('contact_phone', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#555555] mb-1">
              Resume / CV Receiving Email:
            </label>
            <input
              type="email"
              value={job.contact_email}
              onChange={(e) => updateJob('contact_email', e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-[#E5E2DA] focus:border-[#1976D2] outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
