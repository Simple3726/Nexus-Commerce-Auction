import Icon from '../../common/Icon'

export default function RealEstateFormCard({ formData, onChange }) {
  const property = formData.property_details || {
    property_type: 'Apartment / Condominium',
    project_name: '',
    address: '',
    area: '',
    bedrooms: '2',
    bathrooms: '2',
    main_direction: 'Southeast',
    balcony_direction: 'Northeast',
    legal_status: 'Ownership Certificate (Pink Book / Title Deed)',
    furniture_status: 'Fully Furnished (Luxury Imported)',
    floor: '',
    seller_role: 'Certified Real Estate Agent',
    contact_phone: '+84 909 888 777',
    contact_name: 'Alex Nguyen',
  }

  const updateProp = (field, val) => {
    onChange('property_details', {
      ...property,
      [field]: val,
    })
  }

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DA]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-orange-100 text-[#E46E2E] flex items-center justify-center">
            <Icon name="apartment" className="size-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#222222]">
              Property Specifications &amp; Details
            </h2>
            <p className="text-[11px] text-[#777777]">
              Provide structural specifications for prospective buyers to evaluate
            </p>
          </div>
        </div>
        <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
          Real Estate
        </span>
      </div>

      {/* Row 1: Property Type & Project */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Property Type <span className="text-red-500">*</span>
          </label>
          <select
            value={property.property_type}
            onChange={(e) => updateProp('property_type', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all cursor-pointer"
          >
            <option>Apartment / Condominium</option>
            <option>Private House / Townhouse</option>
            <option>Villa / Garden Residence</option>
            <option>Penthouse / Duplex Suite</option>
            <option>Land Plot / Land Project</option>
            <option>Commercial Space / Office</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Project / Community Name (Optional)
          </label>
          <input
            type="text"
            value={property.project_name}
            onChange={(e) => updateProp('project_name', e.target.value)}
            placeholder="e.g., Vinhomes Central Park, Masteri Thao Dien..."
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all placeholder:text-[#9ca3af]"
          />
        </div>
      </div>

      {/* Row 2: Detailed Address */}
      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Property Address <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <Icon
            name="location_on"
            className="size-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2"
          />
          <input
            type="text"
            value={property.address}
            onChange={(e) => updateProp('address', e.target.value)}
            placeholder="Street number, street, ward, district, city..."
            className="w-full text-xs pl-9 pr-3 py-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all placeholder:text-[#9ca3af]"
          />
        </div>
      </div>

      {/* Row 3: Area, Bedrooms, Bathrooms, Floor */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Usable Area (m²) <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            value={property.area}
            onChange={(e) => updateProp('area', e.target.value)}
            placeholder="120"
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none font-semibold shadow-2xs transition-all"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Bedrooms
          </label>
          <select
            value={property.bedrooms}
            onChange={(e) => updateProp('bedrooms', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all cursor-pointer"
          >
            <option>1 Bedroom</option>
            <option>2 Bedrooms</option>
            <option>3 Bedrooms</option>
            <option>4 Bedrooms</option>
            <option>5+ Bedrooms</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Bathrooms / Restrooms
          </label>
          <select
            value={property.bathrooms}
            onChange={(e) => updateProp('bathrooms', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all cursor-pointer"
          >
            <option>1 Bathroom</option>
            <option>2 Bathrooms</option>
            <option>3 Bathrooms</option>
            <option>4+ Bathrooms</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Floor Level
          </label>
          <input
            type="text"
            value={property.floor}
            onChange={(e) => updateProp('floor', e.target.value)}
            placeholder="Floor 15"
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all placeholder:text-[#9ca3af]"
          />
        </div>
      </div>

      {/* Row 4: Directions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Main Door Direction
          </label>
          <select
            value={property.main_direction}
            onChange={(e) => updateProp('main_direction', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all cursor-pointer"
          >
            <option>East</option>
            <option>West</option>
            <option>South</option>
            <option>North</option>
            <option>Southeast</option>
            <option>Northeast</option>
            <option>Southwest</option>
            <option>Northwest</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Balcony / Window Direction
          </label>
          <select
            value={property.balcony_direction}
            onChange={(e) => updateProp('balcony_direction', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all cursor-pointer"
          >
            <option>Southeast</option>
            <option>Northeast</option>
            <option>South</option>
            <option>North</option>
            <option>East</option>
            <option>West</option>
            <option>Southwest</option>
            <option>Northwest</option>
          </select>
        </div>
      </div>

      {/* Row 5: Legal & Furnishing */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Legal Ownership Status <span className="text-red-500">*</span>
          </label>
          <select
            value={property.legal_status}
            onChange={(e) => updateProp('legal_status', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all cursor-pointer"
          >
            <option>Ownership Certificate (Pink Book / Title Deed)</option>
            <option>Sales &amp; Purchase Agreement (SPA)</option>
            <option>Certificate In Progress</option>
            <option>Valid Project Documentation</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Furnishing Condition
          </label>
          <select
            value={property.furniture_status}
            onChange={(e) => updateProp('furniture_status', e.target.value)}
            className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all cursor-pointer"
          >
            <option>Fully Furnished (Luxury Imported)</option>
            <option>Standard Furnished (Basic)</option>
            <option>Unfurnished / Bare Shell</option>
            <option>Negotiable Furnishing</option>
          </select>
        </div>
      </div>

      {/* Row 6: Contact Info */}
      <div className="pt-3 border-t border-[#E5E2DA] space-y-3">
        <div className="text-xs font-bold text-[#222222]">
          Contact details displayed on listing:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#737373] mb-1">
              Posting As:
            </label>
            <select
              value={property.seller_role}
              onChange={(e) => updateProp('seller_role', e.target.value)}
              className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all cursor-pointer"
            >
              <option>Direct Owner</option>
              <option>Certified Real Estate Agent</option>
              <option>Official Distribution Agency</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#737373] mb-1">
              Contact Person Name:
            </label>
            <input
              type="text"
              value={property.contact_name}
              onChange={(e) => updateProp('contact_name', e.target.value)}
              className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#737373] mb-1">
              Contact Phone Number:
            </label>
            <input
              type="tel"
              value={property.contact_phone}
              onChange={(e) => updateProp('contact_phone', e.target.value)}
              className="w-full text-xs p-2.5 rounded-lg border border-[#DDD8CE] bg-[#FAF9F5] focus:bg-white text-[#222222] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] outline-none shadow-2xs transition-all"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
