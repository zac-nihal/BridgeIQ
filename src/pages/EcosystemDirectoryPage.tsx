import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Edit3,
  Download,
  Upload,
  CheckCircle2,
  GitMerge,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useBridgeQ } from '../context/BridgeQContext';
import { ColumnDef, DataTable } from '../components/ui/DataTable';
import { Drawer } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import { SemanticStatusText, VerificationLabel } from '../components/ui/StatusIndicator';
import {
  ActivityLogEntry,
  Contact,
  Investor,
  InvestorCategoryType,
  Mentor,
  Partner,
  PartnerEcosystemCategory,
  Startup,
} from '../types/domain';
import { downloadCsv, formatShortDate, formatUsd, formatUsdExact } from '../utils/formatters';
import { DataQualityIssue, scanDataQuality } from '../utils/dataQuality';

type DirectoryTab =
  | 'startups'
  | 'angels'
  | 'vcs'
  | 'corporates'
  | 'mentors'
  | 'incubators'
  | 'government'
  | 'strategic'
  | 'resources'
  | 'contacts'
  | 'data-quality';

const TAB_CONFIG: Array<{ id: DirectoryTab; label: string }> = [
  { id: 'startups', label: 'Startups' },
  { id: 'angels', label: 'Angel Investors' },
  { id: 'vcs', label: 'VC Firms' },
  { id: 'corporates', label: 'Corporate Investors' },
  { id: 'mentors', label: 'Mentors & Advisors' },
  { id: 'incubators', label: 'Incubators & Accelerators' },
  { id: 'government', label: 'Government Institutions' },
  { id: 'strategic', label: 'Strategic Partners' },
  { id: 'resources', label: 'Resource & Pilot Hosts' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'data-quality', label: 'Data Quality' },
];

export const EcosystemDirectoryPage: React.FC = () => {
  const {
    activeOrgId,
    activeOrg,
    orgStartups,
    orgInvestors,
    orgMentors,
    orgPartners,
    orgContacts,
    orgRelationships,
    orgDocuments,
    orgCleanupTasks,
    currentUser,
    upsertStartup,
    upsertInvestor,
    upsertContact,
    addMentor,
    addPartner,
    archiveEntity,
    verifyDirectoryRecord,
    appendEntityActivity,
    bulkImportStartups,
    bulkImportInvestors,
    addCleanupTask,
    updateCleanupTaskStatus,
    mergeDuplicateContact,
    setSelectedStartupId,
    setSelectedInvestorId,
    setActivePage,
    pushToast,
  } = useBridgeQ();

  const [tab, setTab] = useState<DirectoryTab>('startups');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [verifFilter, setVerifFilter] = useState('ALL');

  // Pagination state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Profile detail drawer state
  const [inspectStartup, setInspectStartup] = useState<Startup | null>(null);
  const [inspectInvestor, setInspectInvestor] = useState<Investor | null>(null);
  const [inspectPartner, setInspectPartner] = useState<Partner | null>(null);
  const [inspectMentor, setInspectMentor] = useState<Mentor | null>(null);
  const [drawerTab, setDrawerTab] = useState<'overview' | 'documents' | 'activity'>('overview');
  const [newActSummary, setNewActSummary] = useState('');
  const [newActType, setNewActType] = useState<ActivityLogEntry['type']>('Meeting');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStartup, setEditingStartup] = useState<Startup | null>(null);
  const [editingInvestor, setEditingInvestor] = useState<Investor | null>(null);
  const [editingMentor, setEditingMentor] = useState<Mentor | null>(null);
  const [editingPartner, setEditingPartner] = useState<Partner | null>(null);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);

  // Startup form fields
  const [sName, setSName] = useState('');
  const [sSector, setSSector] = useState('HealthTech & Diagnostics');
  const [sIndustry, setSIndustry] = useState('Digital Diagnostics');
  const [sStage, setSStage] = useState<Startup['stage']>('Pre-Seed');
  const [sFoundingDate, setSFoundingDate] = useState('2025-01-15');
  const [sLocation, setSLocation] = useState('Doha, Qatar');
  const [sWebsite, setSWebsite] = useState('');
  const [sFounders, setSFounders] = useState('');
  const [sTeam, setSTeam] = useState('8');
  const [sProduct, setSProduct] = useState('');
  const [sTraction, setSTraction] = useState('');
  const [sArr, setSArr] = useState('120000');
  const [sExistingFunding, setSExistingFunding] = useState('0');
  const [sFundraisingReq, setSFundraisingReq] = useState<Startup['fundraisingRequirement']>('Actively Raising');
  const [sTargetRaise, setSTargetRaise] = useState('1000000');
  const [sCashBalance, setSCashBalance] = useState('240000');
  const [sBurn, setSBurn] = useState('40000');
  const [sManager, setSManager] = useState(currentUser.name);
  const [sSummary, setSSummary] = useState('');
  const [sVerif, setSVerif] = useState<Startup['verificationStatus']>('unverified');

  // Investor form fields
  const [iName, setIName] = useState('');
  const [iFirm, setIFirm] = useState('');
  const [iType, setIType] = useState<InvestorCategoryType>('Venture Capital');
  const [iStages, setIStages] = useState<Array<'Pre-Seed' | 'Seed' | 'Series A' | 'Growth'>>(['Seed']);
  const [iSectors, setISectors] = useState('HealthTech & Diagnostics, CleanTech & Grid Software');
  const [iLocation, setILocation] = useState('Doha, Qatar');
  const [iTicketMin, setITicketMin] = useState('250000');
  const [iTicketMax, setITicketMax] = useState('1500000');
  const [iCapacity, setICapacity] = useState('15000000');
  const [iAum, setIAum] = useState('50');
  const [iThesis, setIThesis] = useState('');
  const [iPortfolio, setIPortfolio] = useState('');
  const [iActivity, setIActivity] = useState('');
  const [iContactPerson, setIContactPerson] = useState('');
  const [iIntroPrefs, setIIntroPrefs] = useState('Warm email intro with Readiness Passport');
  const [iTier, setITier] = useState<Investor['relationshipTier']>('Active Partner');
  const [iVerif, setIVerif] = useState<Investor['verificationStatus']>('unverified');

  // Mentor form
  const [mName, setMName] = useState('');
  const [mAffil, setMAffil] = useState('');
  const [mExp, setMExp] = useState('Unit Economics, Go-To-Market');
  const [mHours, setMHours] = useState('10');
  const [mContactPerson, setMContactPerson] = useState('');
  const [mWebsite, setMWebsite] = useState('');

  // Partner / Incubator / Gov / Resource form
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState<PartnerEcosystemCategory>('Strategic Partner');
  const [pSector, setPSector] = useState('Energy & Industrial');
  const [pLocation, setPLocation] = useState('Doha, Qatar');
  const [pWebsite, setPWebsite] = useState('');
  const [pServices, setPServices] = useState('');
  const [pContactPerson, setPContactPerson] = useState('');

  // Contact form
  const [cName, setCName] = useState('');
  const [cRole, setCRole] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('+974 5500 0000');
  const [cEntityType, setCEntityType] = useState<Contact['entityType']>('Startup');
  const [cEntityId, setCEntityId] = useState('');

  // CSV Import Modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvTarget, setCsvTarget] = useState<'startups' | 'investors'>('startups');
  const [csvText, setCsvText] = useState(
    'name,sector,stage,location,targetRaiseUsd,arrUsd,cashBalanceUsd,monthlyBurnUsd,website\nLusail Robotics AI,Industrial Robotics,Seed,Doha Qatar,1500000,180000,320000,45000,https://lusailrobotics.example.qa'
  );

  // Data Quality task modal
  const [taskIssue, setTaskIssue] = useState<DataQualityIssue | null>(null);
  const [taskAssignee, setTaskAssignee] = useState('Tariq Al-Kuwari');
  const [taskDue, setTaskDue] = useState('2026-11-25');

  const isInvestorTab = tab === 'angels' || tab === 'vcs' || tab === 'corporates';
  const isPartnerTab = tab === 'incubators' || tab === 'government' || tab === 'strategic' || tab === 'resources';

  const switchTab = (next: DirectoryTab) => {
    setTab(next);
    setPage(1);
  };

  const uniqueSectors = useMemo(() => {
    const set = new Set<string>();
    orgStartups.forEach((s) => set.add(s.sector));
    orgInvestors.forEach((i) => (i.preferredSectors ?? []).forEach((sec) => set.add(sec)));
    return Array.from(set).sort();
  }, [orgStartups, orgInvestors]);

  const dataQualityIssues = useMemo(
    () =>
      scanDataQuality({
        startups: orgStartups,
        investors: orgInvestors,
        mentors: orgMentors,
        partners: orgPartners,
        contacts: orgContacts,
        relationships: orgRelationships,
      }),
    [orgStartups, orgInvestors, orgMentors, orgPartners, orgContacts, orgRelationships]
  );

  const q = search.trim().toLowerCase();

  const filteredStartups = useMemo(
    () =>
      orgStartups.filter((s) => {
        const matchQ =
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q) ||
          s.industry.toLowerCase().includes(q) ||
          s.founders.join(' ').toLowerCase().includes(q) ||
          s.location.toLowerCase().includes(q);
        const matchStage = stageFilter === 'ALL' || s.stage === stageFilter;
        const matchSector = sectorFilter === 'ALL' || s.sector === sectorFilter;
        const matchVerif = verifFilter === 'ALL' || s.verificationStatus === verifFilter;
        return matchQ && matchStage && matchSector && matchVerif;
      }),
    [orgStartups, q, stageFilter, sectorFilter, verifFilter]
  );

  const filteredInvestors = useMemo(() => {
    return orgInvestors.filter((i) => {
      if (tab === 'angels' && i.firmType !== 'Angel Investor') return false;
      if (tab === 'vcs' && i.firmType !== 'Venture Capital' && i.firmType !== 'Sovereign / Institutional' && i.firmType !== 'Family Office') return false;
      if (tab === 'corporates' && i.firmType !== 'Corporate Investor') return false;
      const matchQ =
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.firm.toLowerCase().includes(q) ||
        i.contactPerson.toLowerCase().includes(q) ||
        i.location.toLowerCase().includes(q) ||
        i.preferredSectors.join(' ').toLowerCase().includes(q);
      const matchSector = sectorFilter === 'ALL' || i.preferredSectors.includes(sectorFilter);
      const matchVerif = verifFilter === 'ALL' || i.verificationStatus === verifFilter;
      return matchQ && matchSector && matchVerif;
    });
  }, [orgInvestors, tab, q, sectorFilter, verifFilter]);

  const filteredMentors = useMemo(
    () =>
      orgMentors.filter(
        (m) =>
          (!q || m.name.toLowerCase().includes(q) || m.affiliation.toLowerCase().includes(q) || m.expertise.join(' ').toLowerCase().includes(q)) &&
          (verifFilter === 'ALL' || m.verificationStatus === verifFilter)
      ),
    [orgMentors, q, verifFilter]
  );

  const filteredPartners = useMemo(() => {
    const targetCategory: PartnerEcosystemCategory | null =
      tab === 'incubators'
        ? 'Incubator & Accelerator'
        : tab === 'government'
        ? 'Government Institution'
        : tab === 'strategic'
        ? 'Strategic Partner'
        : tab === 'resources'
        ? 'Resource Provider & Pilot Host'
        : null;
    return orgPartners.filter(
      (p) =>
        (!targetCategory || p.ecosystemCategory === targetCategory) &&
        (!q || p.name.toLowerCase().includes(q) || p.sectorFocus.toLowerCase().includes(q) || p.location.toLowerCase().includes(q)) &&
        (verifFilter === 'ALL' || p.verificationStatus === verifFilter)
    );
  }, [orgPartners, tab, q, verifFilter]);

  const filteredContacts = useMemo(
    () =>
      orgContacts.filter(
        (c) =>
          (!q || c.fullName.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.roleTitle.toLowerCase().includes(q)) &&
          (verifFilter === 'ALL' || c.verificationStatus === verifFilter)
      ),
    [orgContacts, q, verifFilter]
  );

  const filteredIssues = useMemo(
    () =>
      dataQualityIssues.filter(
        (iss) => !q || iss.entityLabel.toLowerCase().includes(q) || iss.details.toLowerCase().includes(q) || iss.issueType.toLowerCase().includes(q)
      ),
    [dataQualityIssues, q]
  );

  const activeTotalCount =
    tab === 'startups'
      ? filteredStartups.length
      : isInvestorTab
      ? filteredInvestors.length
      : tab === 'mentors'
      ? filteredMentors.length
      : isPartnerTab
      ? filteredPartners.length
      : tab === 'contacts'
      ? filteredContacts.length
      : filteredIssues.length;

  const totalPages = Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginate = <T,>(arr: T[]): T[] => arr.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openCreateModal = () => {
    setEditingStartup(null);
    setEditingInvestor(null);
    setEditingMentor(null);
    setEditingPartner(null);
    setEditingContact(null);

    if (tab === 'startups') {
      setSName('');
      setSSummary('');
      setSWebsite('');
      setSFounders('');
      setSProduct('');
      setSTraction('');
      setSManager(currentUser.name);
      setSVerif('unverified');
    } else if (isInvestorTab) {
      setIName('');
      setIFirm('');
      setIType(
        tab === 'angels'
          ? 'Angel Investor'
          : tab === 'corporates'
          ? 'Corporate Investor'
          : 'Venture Capital'
      );
      setIThesis('');
      setIPortfolio('');
      setIActivity('');
      setIContactPerson('');
      setIVerif('unverified');
    } else if (tab === 'mentors') {
      setMName('');
      setMAffil('');
      setMContactPerson('');
      setMWebsite('');
    } else if (isPartnerTab) {
      setPName('');
      setPWebsite('');
      setPServices('');
      setPContactPerson('');
      setPCategory(
        tab === 'incubators'
          ? 'Incubator & Accelerator'
          : tab === 'government'
          ? 'Government Institution'
          : tab === 'resources'
          ? 'Resource Provider & Pilot Host'
          : 'Strategic Partner'
      );
    } else {
      setCName('');
      setCRole('');
      setCEmail('');
      setCEntityId(orgStartups[0]?.id ?? '');
    }
    setModalOpen(true);
  };

  const openEditStartup = (s: Startup) => {
    setTab('startups');
    setEditingStartup(s);
    setEditingInvestor(null);
    setEditingMentor(null);
    setEditingPartner(null);
    setEditingContact(null);
    setSName(s.name);
    setSSector(s.sector);
    setSIndustry(s.industry);
    setSStage(s.stage);
    setSFoundingDate(s.foundingDate);
    setSLocation(s.location);
    setSWebsite(s.website);
    setSFounders(s.founders.join(', '));
    setSTeam(String(s.teamSize));
    setSProduct(s.product);
    setSTraction(s.traction);
    setSArr(String(s.arrUsd));
    setSExistingFunding(String(s.existingFundingUsd));
    setSFundraisingReq(s.fundraisingRequirement);
    setSTargetRaise(String(s.targetRaiseUsd));
    setSCashBalance(String(s.cashBalanceUsd));
    setSBurn(String(s.monthlyBurnUsd));
    setSManager(s.assignedProgrammeManager);
    setSSummary(s.summary);
    setSVerif(s.verificationStatus);
    setModalOpen(true);
  };

  const openEditInvestor = (i: Investor) => {
    setEditingInvestor(i);
    setEditingStartup(null);
    setEditingMentor(null);
    setEditingPartner(null);
    setEditingContact(null);
    setIName(i.name);
    setIFirm(i.firm);
    setIType(i.firmType);
    setIStages(i.investmentStages);
    setISectors(i.preferredSectors.join(', '));
    setILocation(i.location);
    setITicketMin(String(i.ticketMinUsd));
    setITicketMax(String(i.ticketMaxUsd));
    setICapacity(String(i.availableCapacityUsd));
    setIAum(String(i.aumUsdMillions));
    setIThesis(i.investmentThesis);
    setIPortfolio(i.portfolio.join(', '));
    setIActivity(i.investmentActivity);
    setIContactPerson(i.contactPerson);
    setIIntroPrefs(i.introductionPreferences);
    setITier(i.relationshipTier);
    setIVerif(i.verificationStatus);
    setModalOpen(true);
  };

  const openEditPartner = (p: Partner) => {
    setEditingPartner(p);
    setEditingStartup(null);
    setEditingInvestor(null);
    setEditingMentor(null);
    setEditingContact(null);
    setPName(p.name);
    setPCategory(p.ecosystemCategory);
    setPSector(p.sectorFocus);
    setPLocation(p.location);
    setPWebsite(p.website ?? '');
    setPServices(p.servicesOrMandate ?? '');
    setPContactPerson(p.contactPerson ?? '');
    setModalOpen(true);
  };

  const openEditMentor = (m: Mentor) => {
    setEditingMentor(m);
    setEditingStartup(null);
    setEditingInvestor(null);
    setEditingPartner(null);
    setEditingContact(null);
    setMName(m.name);
    setMAffil(m.affiliation);
    setMExp(m.expertise.join(', '));
    setMHours(String(m.availabilityHoursPerMonth));
    setMContactPerson(m.contactPerson ?? m.name);
    setMWebsite(m.website ?? '');
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);

    if (tab === 'startups' || editingStartup) {
      if (!sName.trim()) return;
      const foundedYear = Number(sFoundingDate.slice(0, 4)) || 2025;
      await upsertStartup({
        id: editingStartup?.id,
        organisationId: activeOrgId,
        name: sName.trim(),
        sector: sSector.trim(),
        industry: sIndustry.trim() || sSector.trim(),
        foundedYear,
        foundingDate: sFoundingDate || `${foundedYear}-01-01`,
        location: sLocation.trim(),
        website: sWebsite.trim(),
        founders: sFounders.split(',').map((x) => x.trim()).filter(Boolean),
        teamSize: Number(sTeam) || 1,
        stage: sStage,
        cohort: editingStartup?.cohort ?? activeOrg?.activeCohort ?? 'Cohort 08 · Autumn 2026',
        summary: sSummary.trim() || 'Venture profile registered in BridgeQ directory.',
        product: sProduct.trim(),
        traction: sTraction.trim(),
        arrUsd: Number(sArr) || 0,
        existingFundingUsd: Number(sExistingFunding) || 0,
        fundraisingRequirement: sFundraisingReq,
        targetRaiseUsd: Number(sTargetRaise) || 0,
        cashBalanceUsd: Number(sCashBalance) || 0,
        monthlyBurnUsd: Number(sBurn) || 0,
        jobsCreated: editingStartup?.jobsCreated ?? (Number(sTeam) || 1),
        patentsOrIpCount: editingStartup?.patentsOrIpCount ?? 0,
        primaryContactId: editingStartup?.primaryContactId ?? '',
        assignedProgrammeManager: sManager.trim() || currentUser.name,
        lastVerifiedDate: sVerif === 'verified' ? today : editingStartup?.lastVerifiedDate ?? today,
        readinessScore: editingStartup?.readinessScore ?? 50,
        verificationStatus: sVerif,
        recordStatus: sVerif === 'verified' ? 'verified' : 'active',
        isIllustrative: editingStartup?.isIllustrative ?? false,
      });
    } else if (isInvestorTab || editingInvestor) {
      if (!iName.trim()) return;
      await upsertInvestor({
        id: editingInvestor?.id,
        organisationId: activeOrgId,
        name: iName.trim(),
        firm: iFirm.trim() || iName.trim(),
        firmType: iType,
        location: iLocation.trim(),
        aumUsdMillions: Number(iAum) || 0,
        availableCapacityUsd: Number(iCapacity) || 0,
        investmentStages: iStages.length > 0 ? iStages : ['Seed'],
        preferredSectors: iSectors.split(',').map((x) => x.trim()).filter(Boolean),
        ticketMinUsd: Number(iTicketMin) || 0,
        ticketMaxUsd: Number(iTicketMax) || 0,
        investmentThesis: iThesis.trim(),
        portfolio: iPortfolio.split(',').map((x) => x.trim()).filter(Boolean),
        investmentActivity: iActivity.trim(),
        contactPerson: iContactPerson.trim(),
        introductionPreferences: iIntroPrefs.trim(),
        activeMandateCount: editingInvestor?.activeMandateCount ?? 0,
        primaryContactId: editingInvestor?.primaryContactId ?? '',
        relationshipTier: iTier,
        lastVerifiedDate: iVerif === 'verified' ? today : editingInvestor?.lastVerifiedDate ?? today,
        verificationStatus: iVerif,
        notes: iThesis.trim() || editingInvestor?.notes || '',
        recordStatus: iVerif === 'verified' ? 'verified' : 'active',
      });
    } else if (tab === 'mentors' || editingMentor) {
      if (!mName.trim()) return;
      await addMentor({
        id: editingMentor?.id,
        organisationId: activeOrgId,
        name: mName.trim(),
        affiliation: mAffil.trim() || 'Independent Advisor',
        expertise: mExp.split(',').map((x) => x.trim()).filter(Boolean),
        location: 'Doha, Qatar',
        website: mWebsite.trim(),
        assignedStartupIds: editingMentor?.assignedStartupIds ?? [],
        availabilityHoursPerMonth: Number(mHours) || 8,
        contactId: editingMentor?.contactId ?? '',
        contactPerson: mContactPerson.trim() || mName.trim(),
        assignedProgrammeManager: currentUser.name,
        lastVerifiedDate: today,
        verificationStatus: editingMentor?.verificationStatus ?? 'unverified',
        recordStatus: 'active',
      });
    } else if (isPartnerTab || editingPartner) {
      if (!pName.trim()) return;
      const partnerType: Partner['partnerType'] =
        pCategory === 'Incubator & Accelerator'
          ? 'Incubator / Accelerator'
          : pCategory === 'Government Institution'
          ? 'Government Agency'
          : pCategory === 'Resource Provider & Pilot Host'
          ? 'Enterprise Pilot'
          : 'Research Lab';
      await addPartner({
        id: editingPartner?.id,
        organisationId: activeOrgId,
        name: pName.trim(),
        ecosystemCategory: pCategory,
        partnerType,
        sectorFocus: pSector.trim(),
        location: pLocation.trim(),
        website: pWebsite.trim(),
        servicesOrMandate: pServices.trim(),
        activePilotStartupIds: editingPartner?.activePilotStartupIds ?? [],
        contactId: editingPartner?.contactId ?? '',
        contactPerson: pContactPerson.trim(),
        assignedProgrammeManager: currentUser.name,
        lastVerifiedDate: today,
        verificationStatus: editingPartner?.verificationStatus ?? 'unverified',
        recordStatus: 'active',
      });
    } else if (tab === 'contacts' || editingContact) {
      if (!cName.trim() || !cEmail.trim()) return;
      await upsertContact({
        id: editingContact?.id,
        organisationId: activeOrgId,
        fullName: cName.trim(),
        roleTitle: cRole.trim() || 'Stakeholder Contact',
        email: cEmail.trim(),
        phone: cPhone.trim(),
        entityType: cEntityType,
        entityId: cEntityId,
        linkedInHandle: '',
        lastVerifiedDate: today,
        verificationStatus: 'unverified',
        recordStatus: 'active',
      });
    }
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    if (tab === 'startups') {
      downloadCsv(
        'bridgeq-startups.csv',
        ['Name', 'Sector', 'Industry', 'Stage', 'Founding Date', 'Location', 'Website', 'Founders', 'Team Size', 'ARR (USD)', 'Target Raise (USD)', 'Cash Balance (USD)', 'Monthly Burn (USD)', 'Manager', 'Last Verified'],
        filteredStartups.map((s) => [
          s.name,
          s.sector,
          s.industry,
          s.stage,
          s.foundingDate,
          s.location,
          s.website,
          s.founders.join('; '),
          s.teamSize,
          s.arrUsd,
          s.targetRaiseUsd,
          s.cashBalanceUsd,
          s.monthlyBurnUsd,
          s.assignedProgrammeManager,
          s.lastVerifiedDate,
        ])
      );
    } else if (isInvestorTab) {
      downloadCsv(
        `bridgeq-${tab}.csv`,
        ['Name', 'Firm', 'Type', 'Stages', 'Preferred Sectors', 'Location', 'Min Ticket', 'Max Ticket', 'Capacity', 'Contact Person', 'Last Verified'],
        filteredInvestors.map((i) => [
          i.name,
          i.firm,
          i.firmType,
          i.investmentStages.join('; '),
          i.preferredSectors.join('; '),
          i.location,
          i.ticketMinUsd,
          i.ticketMaxUsd,
          i.availableCapacityUsd,
          i.contactPerson,
          i.lastVerifiedDate,
        ])
      );
    } else if (isPartnerTab) {
      downloadCsv(
        `bridgeq-${tab}.csv`,
        ['Name', 'Category', 'Sector Focus', 'Location', 'Contact Person', 'Last Verified'],
        filteredPartners.map((p) => [p.name, p.ecosystemCategory, p.sectorFocus, p.location, p.contactPerson ?? '', p.lastVerifiedDate])
      );
    } else if (tab === 'mentors') {
      downloadCsv(
        'bridgeq-mentors.csv',
        ['Name', 'Affiliation', 'Expertise', 'Hours/Month', 'Last Verified'],
        filteredMentors.map((m) => [m.name, m.affiliation, m.expertise.join('; '), m.availabilityHoursPerMonth, m.lastVerifiedDate])
      );
    } else {
      downloadCsv(
        'bridgeq-contacts.csv',
        ['Name', 'Role', 'Entity Type', 'Email', 'Phone'],
        filteredContacts.map((c) => [c.fullName, c.roleTitle, c.entityType, c.email, c.phone])
      );
    }
    pushToast('success', 'CSV export downloaded.');
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      pushToast('error', 'CSV requires a header row and at least one data row.');
      return;
    }
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] ?? '';
      });
      return obj;
    });

    if (csvTarget === 'startups') {
      await bulkImportStartups(
        rows.map((r) => ({
          name: r.name || r.company || 'Imported Startup',
          sector: r.sector || 'Technology',
          stage: (['Pre-Seed', 'Seed', 'Series A', 'Growth'].includes(r.stage) ? r.stage : 'Pre-Seed') as Startup['stage'],
          location: r.location || 'Doha, Qatar',
          targetRaiseUsd: Number(r.targetraiseusd || r.targetamount) || 0,
          arrUsd: Number(r.arrusd || r.revenue) || 0,
          cashBalanceUsd: Number(r.cashbalanceusd) || 0,
          monthlyBurnUsd: Number(r.monthlyburnusd) || 0,
          website: r.website || '',
        }))
      );
    } else {
      await bulkImportInvestors(
        rows.map((r) => ({
          name: r.name || 'Imported Investor',
          firm: r.firm || r.name || '',
          firmType: (['Angel Investor', 'Venture Capital', 'Corporate Investor'].includes(r.firmtype || r.type)
            ? r.firmtype || r.type
            : 'Venture Capital') as InvestorCategoryType,
          location: r.location || 'Doha, Qatar',
          ticketMinUsd: Number(r.ticketminusd) || 100000,
          ticketMaxUsd: Number(r.ticketmaxusd) || 1000000,
          contactPerson: r.contactperson || '',
        }))
      );
    }
    setCsvOpen(false);
  };

  const handleLogActivityInDrawer = async (
    collection: 'startups' | 'investors' | 'mentors' | 'partners',
    id: string
  ) => {
    if (!newActSummary.trim()) return;
    await appendEntityActivity(collection, id, {
      date: new Date().toISOString().slice(0, 10),
      actor: currentUser.name,
      type: newActType,
      summary: newActSummary.trim(),
    });
    setNewActSummary('');
  };

  const handleAssignCleanupTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskIssue) return;
    await addCleanupTask({
      organisationId: activeOrgId,
      entityType: taskIssue.entityType,
      entityId: taskIssue.entityId,
      entityLabel: taskIssue.entityLabel,
      issueType: taskIssue.issueType,
      description: taskIssue.details,
      assignedTo: taskAssignee.trim() || currentUser.name,
      dueDate: taskDue,
      status: 'Open',
      recordStatus: 'active',
    });
    setTaskIssue(null);
  };

  // Column definitions
  const startupCols: ColumnDef<Startup>[] = [
    {
      key: 'name',
      header: 'Startup',
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-100">{r.name}</div>
          <div className="text-[11px] text-slate-400">{r.sector} · {r.location}</div>
        </div>
      ),
    },
    { key: 'stage', header: 'Stage', sortValue: (r) => r.stage, render: (r) => <span className="text-xs text-slate-300">{r.stage}</span> },
    {
      key: 'raise',
      header: 'Target',
      align: 'right',
      sortValue: (r) => r.targetRaiseUsd,
      render: (r) => <span className="font-mono">{formatUsd(r.targetRaiseUsd)}</span>,
    },
    {
      key: 'arr',
      header: 'Revenue / ARR',
      align: 'right',
      sortValue: (r) => r.arrUsd,
      render: (r) => <span className="font-mono text-slate-300">{formatUsd(r.arrUsd)}</span>,
    },
    {
      key: 'manager',
      header: 'Manager',
      render: (r) => <span className="text-xs text-slate-300">{r.assignedProgrammeManager}</span>,
    },
    {
      key: 'verified',
      header: 'Last Verified',
      render: (r) => (
        <div className="space-y-0.5">
          <VerificationLabel status={r.verificationStatus} />
          <div className="text-[10px] font-mono text-slate-500">{formatShortDate(r.lastVerifiedDate)}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => openEditStartup(r)} aria-label={`Edit ${r.name}`} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => archiveEntity('startups', r.id, r.name)} aria-label={`Archive ${r.name}`} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const investorCols: ColumnDef<Investor>[] = [
    {
      key: 'name',
      header: 'Investor & Firm',
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-100">{r.name}</div>
          <div className="text-[11px] text-slate-400">{r.firmType} · {r.location}</div>
        </div>
      ),
    },
    {
      key: 'ticket',
      header: 'Ticket Range',
      align: 'right',
      sortValue: (r) => r.ticketMaxUsd,
      render: (r) => <span className="font-mono text-xs">{formatUsd(r.ticketMinUsd)}–{formatUsd(r.ticketMaxUsd)}</span>,
    },
    {
      key: 'capacity',
      header: 'Available Capacity',
      align: 'right',
      sortValue: (r) => r.availableCapacityUsd,
      render: (r) => <span className="font-mono text-xs text-slate-300">{formatUsd(r.availableCapacityUsd)}</span>,
    },
    {
      key: 'contact',
      header: 'Contact Person',
      render: (r) => <span className="text-xs text-slate-300">{r.contactPerson || '—'}</span>,
    },
    {
      key: 'verif',
      header: 'Last Verified',
      render: (r) => (
        <div className="space-y-0.5">
          <VerificationLabel status={r.verificationStatus} />
          <div className="text-[10px] font-mono text-slate-500">{formatShortDate(r.lastVerifiedDate)}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => openEditInvestor(r)} aria-label={`Edit ${r.name}`} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => archiveEntity('investors', r.id, r.name)} aria-label={`Archive ${r.name}`} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const mentorCols: ColumnDef<Mentor>[] = [
    {
      key: 'name',
      header: 'Mentor / Advisor',
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-100">{r.name}</div>
          <div className="text-[11px] text-slate-400">{r.affiliation}</div>
        </div>
      ),
    },
    { key: 'exp', header: 'Expertise', render: (r) => <span className="text-xs text-slate-300">{r.expertise.join(' · ')}</span> },
    { key: 'hrs', header: 'Hours / Mo', align: 'right', sortValue: (r) => r.availabilityHoursPerMonth, render: (r) => <span className="font-mono">{r.availabilityHoursPerMonth}h</span> },
    {
      key: 'verif',
      header: 'Last Verified',
      render: (r) => (
        <div className="space-y-0.5">
          <VerificationLabel status={r.verificationStatus} />
          <div className="text-[10px] font-mono text-slate-500">{formatShortDate(r.lastVerifiedDate)}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => openEditMentor(r)} aria-label={`Edit ${r.name}`} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => archiveEntity('mentors', r.id, r.name)} aria-label={`Archive ${r.name}`} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const partnerCols: ColumnDef<Partner>[] = [
    {
      key: 'name',
      header: 'Organisation',
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-100">{r.name}</div>
          <div className="text-[11px] text-slate-400">{r.ecosystemCategory} · {r.location}</div>
        </div>
      ),
    },
    { key: 'focus', header: 'Sector / Mandate Focus', render: (r) => <span className="text-xs text-slate-300">{r.sectorFocus}</span> },
    { key: 'contact', header: 'Contact Person', render: (r) => <span className="text-xs text-slate-300">{r.contactPerson || '—'}</span> },
    {
      key: 'verif',
      header: 'Last Verified',
      render: (r) => (
        <div className="space-y-0.5">
          <VerificationLabel status={r.verificationStatus} />
          <div className="text-[10px] font-mono text-slate-500">{formatShortDate(r.lastVerifiedDate)}</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => openEditPartner(r)} aria-label={`Edit ${r.name}`} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100">
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => archiveEntity('partners', r.id, r.name)} aria-label={`Archive ${r.name}`} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const contactCols: ColumnDef<Contact>[] = [
    {
      key: 'name',
      header: 'Contact',
      sortValue: (r) => r.fullName,
      render: (r) => (
        <div>
          <div className="font-medium text-slate-100">{r.fullName}</div>
          <div className="text-[11px] text-slate-400">{r.roleTitle}</div>
        </div>
      ),
    },
    { key: 'entity', header: 'Entity Type', render: (r) => <span className="text-xs text-slate-300">{r.entityType}</span> },
    { key: 'email', header: 'Email', render: (r) => <span className="font-mono text-xs text-slate-300">{r.email}</span> },
    { key: 'phone', header: 'Phone', render: (r) => <span className="font-mono text-xs text-slate-400">{r.phone}</span> },
    { key: 'verif', header: 'Verification', render: (r) => <VerificationLabel status={r.verificationStatus} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => archiveEntity('contacts', r.id, r.fullName)}
          aria-label={`Archive ${r.fullName}`}
          className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      ),
    },
  ];

  const addButtonLabel =
    tab === 'startups'
      ? 'Add Startup'
      : isInvestorTab
      ? 'Add Investor'
      : tab === 'mentors'
      ? 'Add Mentor'
      : isPartnerTab
      ? 'Add Partner Actor'
      : 'Add Contact';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">Phase 1 · MAP · Full Stakeholder Directory & Data Quality</div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 mt-1">Ecosystem Directory</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tab !== 'data-quality' && (
            <>
              <button
                type="button"
                onClick={() => setCsvOpen(true)}
                className="h-9 px-3 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="h-9 px-3 rounded-lg border border-slate-700 hover:border-slate-600 text-xs font-medium text-slate-200 hover:bg-slate-800/60 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{addButtonLabel}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Category Navigation Strip (All 9 Ecosystem Actor Types + Contacts + Data Quality) */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#111726] border border-slate-800/90 rounded-xl">
        {TAB_CONFIG.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-indigo-600 text-white'
                  : item.id === 'data-quality' && dataQualityIssues.length > 0
                  ? 'text-amber-300 hover:text-amber-200 hover:bg-slate-800/50'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
              }`}
            >
              {item.id === 'data-quality' ? `Data Quality (${dataQualityIssues.length})` : item.label}
            </button>
          );
        })}
      </div>

      {/* Search & Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, sector, founder, contact..."
              className="h-9 pl-8 pr-3 rounded-lg bg-[#111726] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 w-64"
            />
          </div>
          {tab === 'startups' && (
            <select
              value={stageFilter}
              onChange={(e) => {
                setStageFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by stage"
              className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 text-xs text-slate-200"
            >
              <option value="ALL">All Stages</option>
              <option value="Pre-Seed">Pre-Seed</option>
              <option value="Seed">Seed</option>
              <option value="Series A">Series A</option>
              <option value="Growth">Growth</option>
            </select>
          )}
          {(tab === 'startups' || isInvestorTab) && (
            <select
              value={sectorFilter}
              onChange={(e) => {
                setSectorFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by sector"
              className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 text-xs text-slate-200 max-w-[200px]"
            >
              <option value="ALL">All Sectors</option>
              {uniqueSectors.map((sec) => (
                <option key={sec} value={sec}>{sec}</option>
              ))}
            </select>
          )}
          {tab !== 'data-quality' && (
            <select
              value={verifFilter}
              onChange={(e) => {
                setVerifFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by verification"
              className="h-9 px-3 rounded-lg bg-[#111726] border border-slate-800 text-xs text-slate-200"
            >
              <option value="ALL">All Verification</option>
              <option value="verified">Verified Only</option>
              <option value="unverified">Unverified Only</option>
            </select>
          )}
        </div>

        {/* Pagination Controls */}
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-mono tabular-nums">
            {activeTotalCount} record{activeTotalCount === 1 ? '' : 's'}
          </span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Rows per page"
            className="h-8 px-2 rounded-lg bg-[#111726] border border-slate-800 text-xs text-slate-200"
          >
            <option value={5}>5 / page</option>
            <option value={10}>10 / page</option>
            <option value={25}>25 / page</option>
          </select>
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-8 w-8 rounded-lg border border-slate-800 bg-[#111726] flex items-center justify-center disabled:opacity-40 hover:bg-slate-800"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums px-2 text-slate-300">
              {safePage}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 w-8 rounded-lg border border-slate-800 bg-[#111726] flex items-center justify-center disabled:opacity-40 hover:bg-slate-800"
              aria-label="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Tables */}
      {tab === 'startups' && (
        <DataTable
          rows={paginate(filteredStartups)}
          columns={startupCols}
          keyField={(r) => r.id}
          onRowClick={(r) => {
            setDrawerTab('overview');
            setInspectStartup(r);
          }}
        />
      )}
      {isInvestorTab && (
        <DataTable
          rows={paginate(filteredInvestors)}
          columns={investorCols}
          keyField={(r) => r.id}
          onRowClick={(r) => {
            setDrawerTab('overview');
            setInspectInvestor(r);
          }}
        />
      )}
      {tab === 'mentors' && (
        <DataTable
          rows={paginate(filteredMentors)}
          columns={mentorCols}
          keyField={(r) => r.id}
          onRowClick={(r) => setInspectMentor(r)}
        />
      )}
      {isPartnerTab && (
        <DataTable
          rows={paginate(filteredPartners)}
          columns={partnerCols}
          keyField={(r) => r.id}
          onRowClick={(r) => setInspectPartner(r)}
        />
      )}
      {tab === 'contacts' && (
        <DataTable rows={paginate(filteredContacts)} columns={contactCols} keyField={(r) => r.id} />
      )}

      {/* MODULE D — DATA QUALITY VIEW */}
      {tab === 'data-quality' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {(['Missing Fields', 'Stale Record', 'Duplicate Contact', 'Unverified Relationship'] as const).map((type) => (
              <div key={type} className="bg-[#111726] border border-slate-800/90 rounded-xl p-4">
                <div className="text-xs text-slate-400">{type}</div>
                <div className="text-2xl font-mono font-semibold text-slate-100 tabular-nums mt-1">
                  {dataQualityIssues.filter((i) => i.issueType === type).length}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden divide-y divide-slate-800/80">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Detected Data Verification & Hygiene Exceptions</h2>
              <span className="text-xs text-slate-400">Stale threshold: &gt;30 days since last verification</span>
            </div>
            {paginate(filteredIssues).length === 0 ? (
              <div className="p-8 text-center text-xs text-emerald-400">All ecosystem records pass data verification checks.</div>
            ) : (
              paginate(filteredIssues).map((issue) => (
                <div key={issue.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <SemanticStatusText
                        tone={issue.severity === 'High' ? 'critical' : 'warning'}
                        label={`${issue.issueType} · ${issue.entityType}`}
                      />
                      {issue.lastVerifiedDate && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="font-mono text-slate-400">Last Verified {formatShortDate(issue.lastVerifiedDate)}</span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-slate-100">{issue.entityLabel}</div>
                    <div className="text-xs text-slate-400">{issue.details}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {issue.issueType === 'Duplicate Contact' && issue.duplicateTargetId && (
                      <button
                        type="button"
                        onClick={() => mergeDuplicateContact(issue.duplicateTargetId!, issue.entityId)}
                        className="h-8 px-3 rounded-lg bg-amber-600/20 border border-amber-500/40 hover:bg-amber-600/30 text-xs font-medium text-amber-200 inline-flex items-center gap-1.5"
                      >
                        <GitMerge className="w-3.5 h-3.5" />
                        <span>Merge Duplicate</span>
                      </button>
                    )}
                    {issue.issueType !== 'Duplicate Contact' && (
                      <button
                        type="button"
                        onClick={() => {
                          const col =
                            issue.entityType === 'Startup'
                              ? 'startups'
                              : issue.entityType === 'Investor'
                              ? 'investors'
                              : issue.entityType === 'Relationship'
                              ? 'relationships'
                              : issue.entityType === 'Mentor'
                              ? 'mentors'
                              : issue.entityType === 'Partner'
                              ? 'partners'
                              : 'contacts';
                          verifyDirectoryRecord(col, issue.entityId, issue.entityLabel);
                        }}
                        className="h-8 px-3 rounded-lg bg-emerald-600/20 border border-emerald-500/40 hover:bg-emerald-600/30 text-xs font-medium text-emerald-300 inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Verified Today</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTaskIssue(issue)}
                      className="h-8 px-3 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Assign Cleanup Task</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Assigned Cleanup Tasks */}
          <div className="bg-[#111726] border border-slate-800/90 rounded-xl overflow-hidden divide-y divide-slate-800/80">
            <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Assigned Data Cleanup Tasks ({orgCleanupTasks.length})</h2>
            </div>
            {orgCleanupTasks.map((t) => (
              <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-100">{t.entityLabel} · {t.issueType}</div>
                  <div className="text-slate-400 mt-0.5">{t.description}</div>
                  <div className="text-slate-500 mt-1 font-mono">Assigned to {t.assignedTo} · Due {formatShortDate(t.dueDate)}</div>
                </div>
                <select
                  value={t.status}
                  onChange={(e) => updateCleanupTaskStatus(t.id, e.target.value as 'Open' | 'In Review' | 'Resolved')}
                  className="h-8 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-xs text-slate-200 shrink-0"
                >
                  <option value="Open">Open</option>
                  <option value="In Review">In Review</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STARTUP DETAIL DRAWER */}
      <Drawer
        open={Boolean(inspectStartup)}
        onClose={() => setInspectStartup(null)}
        title={inspectStartup?.name ?? ''}
        subtitle={inspectStartup ? `${inspectStartup.sector} · ${inspectStartup.industry} · ${inspectStartup.stage}` : ''}
        widthClass="max-w-2xl"
      >
        {inspectStartup && (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <VerificationLabel status={inspectStartup.verificationStatus} />
              <div className="font-mono text-slate-400">
                Last verified {formatShortDate(inspectStartup.lastVerifiedDate)} · Manager: {inspectStartup.assignedProgrammeManager}
              </div>
            </div>

            <div className="inline-flex gap-1 p-1 bg-[#0B0F19] border border-slate-800 rounded-lg">
              {(['overview', 'documents', 'activity'] as const).map((dt) => (
                <button
                  key={dt}
                  type="button"
                  onClick={() => setDrawerTab(dt)}
                  className={`px-3 py-1 rounded-md text-xs font-medium capitalize ${
                    drawerTab === dt ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {dt}
                </button>
              ))}
            </div>

            {drawerTab === 'overview' && (
              <div className="space-y-4">
                <p className="text-sm text-slate-200 leading-relaxed">{inspectStartup.summary}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-3 border-y border-slate-800/80">
                  <div><div className="text-slate-400">Founders</div><div className="text-slate-100 font-medium mt-0.5">{inspectStartup.founders.join(', ') || 'Missing'}</div></div>
                  <div><div className="text-slate-400">Founding Date</div><div className="font-mono text-slate-100 mt-0.5">{inspectStartup.foundingDate}</div></div>
                  <div><div className="text-slate-400">Website</div><div className="text-blue-400 truncate mt-0.5">{inspectStartup.website || 'Missing'}</div></div>
                  <div><div className="text-slate-400">Target Raise</div><div className="font-mono text-slate-100 font-semibold mt-0.5">{formatUsdExact(inspectStartup.targetRaiseUsd)}</div></div>
                  <div><div className="text-slate-400">Existing Funding</div><div className="font-mono text-slate-100 mt-0.5">{formatUsdExact(inspectStartup.existingFundingUsd)}</div></div>
                  <div><div className="text-slate-400">Revenue / ARR</div><div className="font-mono text-slate-100 mt-0.5">{formatUsdExact(inspectStartup.arrUsd)}</div></div>
                  <div><div className="text-slate-400">Cash Balance</div><div className="font-mono text-slate-100 mt-0.5">{formatUsdExact(inspectStartup.cashBalanceUsd)}</div></div>
                  <div><div className="text-slate-400">Monthly Net Burn</div><div className="font-mono text-slate-100 mt-0.5">{formatUsdExact(inspectStartup.monthlyBurnUsd)}</div></div>
                  <div><div className="text-slate-400">Fundraising Status</div><div className="text-slate-100 mt-0.5">{inspectStartup.fundraisingRequirement}</div></div>
                </div>
                <div>
                  <div className="font-semibold text-slate-200 mb-1">Product & Technology</div>
                  <p className="text-slate-300">{inspectStartup.product || 'Not recorded'}</p>
                </div>
                <div>
                  <div className="font-semibold text-slate-200 mb-1">Verified Traction</div>
                  <p className="text-slate-300">{inspectStartup.traction || 'Not recorded'}</p>
                </div>
              </div>
            )}

            {drawerTab === 'documents' && (
              <div className="space-y-2.5">
                {orgDocuments.filter((d) => d.entityId === inspectStartup.id).length === 0 ? (
                  <p className="text-slate-400 py-4">No documents linked to this startup yet.</p>
                ) : (
                  orgDocuments
                    .filter((d) => d.entityId === inspectStartup.id)
                    .map((d) => (
                      <div key={d.id} className="p-3 rounded-lg bg-[#0D1322] border border-slate-800 flex items-center justify-between">
                        <div>
                          <div className="font-medium text-slate-100">{d.title}</div>
                          <div className="text-slate-400 mt-0.5">{d.docCategory} · {d.fileSizeLabel} · Reviewed by {d.lastReviewedBy}</div>
                        </div>
                        <VerificationLabel status={d.verificationStatus} />
                      </div>
                    ))
                )}
              </div>
            )}

            {drawerTab === 'activity' && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <select
                    value={newActType}
                    onChange={(e) => setNewActType(e.target.value as ActivityLogEntry['type'])}
                    className="h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-200"
                  >
                    <option value="Meeting">Meeting</option>
                    <option value="Verification">Verification</option>
                    <option value="Document">Document</option>
                    <option value="Outreach">Outreach</option>
                  </select>
                  <input
                    value={newActSummary}
                    onChange={(e) => setNewActSummary(e.target.value)}
                    placeholder="Log interaction or verification note..."
                    className="flex-1 h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleLogActivityInDrawer('startups', inspectStartup.id)}
                    className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
                  >
                    Log
                  </button>
                </div>
                <div className="space-y-2">
                  {(inspectStartup.activityHistory ?? []).map((act) => (
                    <div key={act.id} className="p-3 rounded-lg bg-[#0D1322] border border-slate-800">
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span className="text-blue-400 font-medium">{act.type}</span>
                        <span className="font-mono">{act.date} · {act.actor}</span>
                      </div>
                      <div className="text-slate-200 mt-1">{act.summary}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedStartupId(inspectStartup.id);
                  setInspectStartup(null);
                  setActivePage('startup-readiness');
                }}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
              >
                Open Readiness Passport
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = inspectStartup;
                  setInspectStartup(null);
                  openEditStartup(target);
                }}
                className="h-9 px-4 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200"
              >
                Edit Startup
              </button>
              <button
                type="button"
                onClick={() => verifyDirectoryRecord('startups', inspectStartup.id, inspectStartup.name)}
                className="h-9 px-4 rounded-lg border border-emerald-700/60 hover:bg-emerald-950/40 text-emerald-300"
              >
                Mark Verified Today
              </button>
            </div>
          </div>
        )}
      </Drawer>

      {/* INVESTOR DETAIL DRAWER */}
      <Drawer
        open={Boolean(inspectInvestor)}
        onClose={() => setInspectInvestor(null)}
        title={inspectInvestor?.name ?? ''}
        subtitle={inspectInvestor ? `${inspectInvestor.firm} · ${inspectInvestor.firmType} · ${inspectInvestor.location}` : ''}
        widthClass="max-w-2xl"
      >
        {inspectInvestor && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <VerificationLabel status={inspectInvestor.verificationStatus} />
              <span className="font-mono text-slate-400">Last Verified: {formatShortDate(inspectInvestor.lastVerifiedDate)}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 py-3 border-b border-slate-800/80">
              <div><div className="text-slate-400">Ticket Range</div><div className="font-mono text-slate-100 mt-0.5">{formatUsd(inspectInvestor.ticketMinUsd)}–{formatUsd(inspectInvestor.ticketMaxUsd)}</div></div>
              <div><div className="text-slate-400">Available Capacity</div><div className="font-mono text-slate-100 mt-0.5">{formatUsd(inspectInvestor.availableCapacityUsd)}</div></div>
              <div><div className="text-slate-400">Contact Person</div><div className="text-slate-100 mt-0.5">{inspectInvestor.contactPerson || '—'}</div></div>
              <div><div className="text-slate-400">Stages</div><div className="text-slate-200 mt-0.5">{inspectInvestor.investmentStages.join(', ')}</div></div>
              <div className="col-span-2"><div className="text-slate-400">Preferred Sectors</div><div className="text-slate-200 mt-0.5">{inspectInvestor.preferredSectors.join(' · ')}</div></div>
            </div>
            <div><div className="font-semibold text-slate-200 mb-1">Investment Thesis</div><p className="text-slate-300 leading-relaxed">{inspectInvestor.investmentThesis}</p></div>
            <div><div className="font-semibold text-slate-200 mb-1">Portfolio</div><p className="text-slate-300">{inspectInvestor.portfolio.join(', ') || 'None listed'}</p></div>
            <div><div className="font-semibold text-slate-200 mb-1">Investment Activity</div><p className="text-slate-300">{inspectInvestor.investmentActivity || '—'}</p></div>
            <div><div className="font-semibold text-slate-200 mb-1">Introduction Preferences</div><p className="text-slate-300">{inspectInvestor.introductionPreferences}</p></div>
            <div className="pt-3 border-t border-slate-800 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedInvestorId(inspectInvestor.id);
                  setInspectInvestor(null);
                  setActivePage('investor-intelligence');
                }}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
              >
                Open Investor Intelligence
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = inspectInvestor;
                  setInspectInvestor(null);
                  openEditInvestor(target);
                }}
                className="h-9 px-4 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200"
              >
                Edit Investor
              </button>
            </div>
          </div>
        )}
      </Drawer>

      {/* PARTNER / MENTOR DETAIL DRAWER */}
      <Drawer
        open={Boolean(inspectPartner || inspectMentor)}
        onClose={() => {
          setInspectPartner(null);
          setInspectMentor(null);
        }}
        title={inspectPartner?.name ?? inspectMentor?.name ?? ''}
        subtitle={inspectPartner ? `${inspectPartner.ecosystemCategory} · ${inspectPartner.location}` : inspectMentor?.affiliation}
      >
        {inspectPartner && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <VerificationLabel status={inspectPartner.verificationStatus} />
              <span className="font-mono text-slate-400">Verified {formatShortDate(inspectPartner.lastVerifiedDate)}</span>
            </div>
            <div><div className="text-slate-400">Sector / Focus</div><div className="text-slate-100 mt-0.5">{inspectPartner.sectorFocus}</div></div>
            <div><div className="text-slate-400">Services / Mandate</div><div className="text-slate-200 mt-0.5 leading-relaxed">{inspectPartner.servicesOrMandate || '—'}</div></div>
            <div><div className="text-slate-400">Contact Person</div><div className="text-slate-100 mt-0.5">{inspectPartner.contactPerson || '—'}</div></div>
            <button
              type="button"
              onClick={() => {
                const target = inspectPartner;
                setInspectPartner(null);
                openEditPartner(target);
              }}
              className="h-9 px-4 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200"
            >
              Edit Partner
            </button>
          </div>
        )}
        {inspectMentor && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <VerificationLabel status={inspectMentor.verificationStatus} />
              <span className="font-mono text-slate-400">{inspectMentor.availabilityHoursPerMonth} hrs/month</span>
            </div>
            <div><div className="text-slate-400">Expertise</div><div className="text-slate-100 mt-0.5">{inspectMentor.expertise.join(' · ')}</div></div>
            <div><div className="text-slate-400">Notes</div><div className="text-slate-300 mt-0.5">{inspectMentor.notes || '—'}</div></div>
            <button
              type="button"
              onClick={() => {
                const target = inspectMentor;
                setInspectMentor(null);
                openEditMentor(target);
              }}
              className="h-9 px-4 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200"
            >
              Edit Mentor
            </button>
          </div>
        )}
      </Drawer>

      {/* CREATE / EDIT MODAL */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingStartup
            ? `Edit Startup · ${editingStartup.name}`
            : editingInvestor
            ? `Edit Investor · ${editingInvestor.name}`
            : editingPartner
            ? `Edit Partner · ${editingPartner.name}`
            : editingMentor
            ? `Edit Mentor · ${editingMentor.name}`
            : addButtonLabel
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveModal} className="space-y-4 text-xs">
          {(tab === 'startups' || editingStartup) && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Company Name *</label><input required value={sName} onChange={(e) => setSName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Website</label><input value={sWebsite} onChange={(e) => setSWebsite(e.target.value)} placeholder="https://..." className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="block text-slate-300 mb-1">Sector</label><input value={sSector} onChange={(e) => setSSector(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Industry</label><input value={sIndustry} onChange={(e) => setSIndustry(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div>
                  <label className="block text-slate-300 mb-1">Development Stage</label>
                  <select value={sStage} onChange={(e) => setSStage(e.target.value as Startup['stage'])} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                    <option value="Pre-Seed">Pre-Seed</option><option value="Seed">Seed</option><option value="Series A">Series A</option><option value="Growth">Growth</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="block text-slate-300 mb-1">Founders (comma-sep)</label><input value={sFounders} onChange={(e) => setSFounders(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Founding Date</label><input type="date" value={sFoundingDate} onChange={(e) => setSFoundingDate(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
                <div><label className="block text-slate-300 mb-1">Team Size</label><input type="number" value={sTeam} onChange={(e) => setSTeam(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="block text-slate-300 mb-1">Location</label><input value={sLocation} onChange={(e) => setSLocation(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Assigned Manager</label><input value={sManager} onChange={(e) => setSManager(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div>
                  <label className="block text-slate-300 mb-1">Fundraising Requirement</label>
                  <select value={sFundraisingReq} onChange={(e) => setSFundraisingReq(e.target.value as Startup['fundraisingRequirement'])} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                    <option value="Actively Raising">Actively Raising</option><option value="Preparing Round">Preparing Round</option><option value="Not Currently Raising">Not Currently Raising</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-5 gap-2">
                <div><label className="block text-slate-300 mb-1">Target ($)</label><input type="number" value={sTargetRaise} onChange={(e) => setSTargetRaise(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
                <div><label className="block text-slate-300 mb-1">Revenue ($)</label><input type="number" value={sArr} onChange={(e) => setSArr(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
                <div><label className="block text-slate-300 mb-1">Existing ($)</label><input type="number" value={sExistingFunding} onChange={(e) => setSExistingFunding(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
                <div><label className="block text-slate-300 mb-1">Cash Bal ($)</label><input type="number" value={sCashBalance} onChange={(e) => setSCashBalance(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
                <div><label className="block text-slate-300 mb-1">Net Burn ($)</label><input type="number" value={sBurn} onChange={(e) => setSBurn(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Product</label><input value={sProduct} onChange={(e) => setSProduct(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Traction</label><input value={sTraction} onChange={(e) => setSTraction(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
              <div><label className="block text-slate-300 mb-1">Description</label><textarea rows={2} value={sSummary} onChange={(e) => setSSummary(e.target.value)} className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
            </>
          )}

          {(isInvestorTab || editingInvestor) && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Investor Display Name *</label><input required value={iName} onChange={(e) => setIName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Firm / Syndicate</label><input value={iFirm} onChange={(e) => setIFirm(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Investor Type</label>
                  <select value={iType} onChange={(e) => setIType(e.target.value as InvestorCategoryType)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                    <option value="Angel Investor">Angel Investor</option>
                    <option value="Venture Capital">Venture Capital</option>
                    <option value="Corporate Investor">Corporate Investor</option>
                    <option value="Sovereign / Institutional">Sovereign / Institutional</option>
                    <option value="Family Office">Family Office</option>
                  </select>
                </div>
                <div><label className="block text-slate-300 mb-1">Geography</label><input value={iLocation} onChange={(e) => setILocation(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Contact Person</label><input value={iContactPerson} onChange={(e) => setIContactPerson(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
              <div className="grid grid-cols-4 gap-3">
                <div><label className="block text-slate-300 mb-1">Min Ticket ($)</label><input type="number" value={iTicketMin} onChange={(e) => setITicketMin(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
                <div><label className="block text-slate-300 mb-1">Max Ticket ($)</label><input type="number" value={iTicketMax} onChange={(e) => setITicketMax(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
                <div><label className="block text-slate-300 mb-1">Capacity ($)</label><input type="number" value={iCapacity} onChange={(e) => setICapacity(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
                <div><label className="block text-slate-300 mb-1">AUM ($M)</label><input type="number" value={iAum} onChange={(e) => setIAum(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
              </div>
              <div><label className="block text-slate-300 mb-1">Preferred Sectors (comma-sep)</label><input value={iSectors} onChange={(e) => setISectors(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              <div><label className="block text-slate-300 mb-1">Investment Thesis</label><textarea rows={2} value={iThesis} onChange={(e) => setIThesis(e.target.value)} className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Portfolio Companies</label><input value={iPortfolio} onChange={(e) => setIPortfolio(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Introduction Preferences</label><input value={iIntroPrefs} onChange={(e) => setIIntroPrefs(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
            </>
          )}

          {(tab === 'mentors' || editingMentor) && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Mentor Name *</label><input required value={mName} onChange={(e) => setMName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Affiliation</label><input value={mAffil} onChange={(e) => setMAffil(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Expertise (comma-sep)</label><input value={mExp} onChange={(e) => setMExp(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Monthly Hours</label><input type="number" value={mHours} onChange={(e) => setMHours(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
              </div>
            </>
          )}

          {(isPartnerTab || editingPartner) && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Organisation Name *</label><input required value={pName} onChange={(e) => setPName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div>
                  <label className="block text-slate-300 mb-1">Ecosystem Category</label>
                  <select value={pCategory} onChange={(e) => setPCategory(e.target.value as PartnerEcosystemCategory)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                    <option value="Incubator & Accelerator">Incubator & Accelerator</option>
                    <option value="Government Institution">Government Institution</option>
                    <option value="Strategic Partner">Strategic Partner</option>
                    <option value="Resource Provider & Pilot Host">Resource Provider & Pilot Host</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="block text-slate-300 mb-1">Sector Focus</label><input value={pSector} onChange={(e) => setPSector(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Location</label><input value={pLocation} onChange={(e) => setPLocation(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Contact Person</label><input value={pContactPerson} onChange={(e) => setPContactPerson(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
              <div><label className="block text-slate-300 mb-1">Services / Mandate</label><textarea rows={2} value={pServices} onChange={(e) => setPServices(e.target.value)} className="w-full p-2.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
            </>
          )}

          {tab === 'contacts' && !editingStartup && !editingInvestor && !editingPartner && !editingMentor && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Full Name *</label><input required value={cName} onChange={(e) => setCName(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Role Title</label><input value={cRole} onChange={(e) => setCRole(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-slate-300 mb-1">Email *</label><input required type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
                <div><label className="block text-slate-300 mb-1">Phone</label><input value={cPhone} onChange={(e) => setCPhone(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1">Entity Type</label>
                  <select value={cEntityType} onChange={(e) => setCEntityType(e.target.value as Contact['entityType'])} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                    <option value="Startup">Startup</option><option value="Investor">Investor</option><option value="Mentor">Mentor</option><option value="Partner">Partner</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Linked Entity</label>
                  <select value={cEntityId} onChange={(e) => setCEntityId(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                    {orgStartups.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    {orgInvestors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">Cancel</button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">Save Record</button>
          </div>
        </form>
      </Modal>

      {/* CSV IMPORT MODAL */}
      <Modal open={csvOpen} onClose={() => setCsvOpen(false)} title="Import Ecosystem Records from CSV" maxWidthClass="max-w-2xl">
        <form onSubmit={handleConfirmCsvImport} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Import Target</label>
              <select value={csvTarget} onChange={(e) => setCsvTarget(e.target.value as 'startups' | 'investors')} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100">
                <option value="startups">Startups</option>
                <option value="investors">Investors</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Upload .csv File (Optional)</label>
              <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} className="w-full text-slate-300 pt-1.5" />
            </div>
          </div>
          <div>
            <label className="block text-slate-300 mb-1">CSV Payload</label>
            <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full p-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono text-[11px]" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setCsvOpen(false)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">Cancel</button>
            <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">Import Rows</button>
          </div>
        </form>
      </Modal>

      {/* ASSIGN DATA CLEANUP TASK MODAL */}
      <Modal open={Boolean(taskIssue)} onClose={() => setTaskIssue(null)} title="Assign Data Cleanup Task">
        {taskIssue && (
          <form onSubmit={handleAssignCleanupTask} className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-[#0B0F19] border border-slate-800">
              <div className="font-semibold text-slate-100">{taskIssue.entityLabel}</div>
              <div className="text-slate-400 mt-1">{taskIssue.details}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-slate-300 mb-1">Assign To</label><input value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100" /></div>
              <div><label className="block text-slate-300 mb-1">Due Date</label><input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-[#0B0F19] border border-slate-700 text-slate-100 font-mono" /></div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button type="button" onClick={() => setTaskIssue(null)} className="h-9 px-4 rounded-lg border border-slate-700 text-slate-300">Cancel</button>
              <button type="submit" className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium">Assign Task</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
