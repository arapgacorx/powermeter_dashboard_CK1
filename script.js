// Professional Power Monitoring Dashboard - Complete JavaScript
// API Configuration
const API_URL = 'https://script.google.com/macros/s/AKfycbyi2QDo68WUiawqo5s7PXX64kv_0cUaSBW5vcENvRk-6LS60vHRPaTKNLkdypZY1VRu/exec';

// Global State Management
const GlobalState = {
    charts: {},
    autoUpdateInterval: null,
    isAutoUpdating: false,
    currentData: {},
    originalTableData: [],
    filteredTableData: [],
    currentPage: 1,
    entriesPerPage: 10,
    connectionStatus: 'connected',
    lastSuccessfulFetch: Date.now()
};

// Application Configuration
const Config = {
    API_TIMEOUT: 30000,
    REALTIME_UPDATE_INTERVAL: 5000,
    CONNECTION_CHECK_INTERVAL: 60000,
    MAX_DATE_RANGE_DAYS: 31,
    NOTIFICATION_DURATION: 5000,
    INDONESIAN_RATES: {
        RESIDENTIAL_450VA: 1467.28,
        RESIDENTIAL_900VA: 1699.53,
        COMMERCIAL_LOW: 1500,
        INDUSTRIAL_LOW: 1200
    }
};

// IEEE Power Quality Standards
const IEEEStandards = {
    VOLTAGE_NOMINAL: 220,
    VOLTAGE_WARNING_TOLERANCE: 0.10,
    VOLTAGE_CRITICAL_TOLERANCE: 0.20,
    FREQUENCY_NOMINAL: 50,
    FREQUENCY_TOLERANCE: 0.02,
    POWER_FACTOR_MINIMUM: 0.8,
    CURRENT_HIGH_THRESHOLD: 80,
    CURRENT_CRITICAL_THRESHOLD: 100
};

// Utility Functions
const Utils = {
    safeParseFloat(value, fallback = 0) {
        const parsed = parseFloat(value);
        return isNaN(parsed) ? fallback : parsed;
    },

    safeElementUpdate(elementId, value, property = 'textContent') {
        const element = document.getElementById(elementId);
        if (element) {
            element[property] = value;
        }
    },

    formatCurrency(value) {
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0
        }).format(value);
    },

    formatNumber(value, decimals = 2) {
        return new Intl.NumberFormat('id-ID', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        }).format(value);
    },

    formatDateTime(date) {
        return new Intl.DateTimeFormat('id-ID', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }).format(new Date(date));
    },

    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            clearTimeout(timeout);
            timeout = setTimeout(() => func(...args), wait);
        };
    }
};

// API Interface
const APIInterface = {
    async makeRequest(endpoint, signal) {
        console.log(`🌐 API Request: ${API_URL}${endpoint}`);
        
        try {
            const response = await fetch(`${API_URL}${endpoint}`, {
                method: 'GET',
                mode: 'cors', // Explicitly set CORS mode
                headers: { 
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                signal
            });

            console.log(`📡 Response Status: ${response.status}`);

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const data = await response.json();
            console.log('✅ API Response:', data);
            return data;
        } catch (error) {
            console.error('❌ API Error:', error);
            
            // More detailed error message
            if (error.name === 'TypeError' && error.message === 'Failed to fetch') {
                console.error('🚫 CORS Error or Network Issue. Check:');
                console.error('   1. Google Apps Script deployed with "Anyone" access');
                console.error('   2. Not using localhost (use GitHub Pages or direct file)');
                console.error('   3. API URL is correct');
            }
            
            throw error;
        }
    },

    async loadDevices() {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);
        
        try {
            const data = await this.makeRequest('?sts=read_dev', controller.signal);
            clearTimeout(timeoutId);
            return data.device || [];
        } catch (error) {
            clearTimeout(timeoutId);
            throw error;
        }
    },

    async fetchPowerData(deviceId, startDate, endDate) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), Config.API_TIMEOUT);
        
        try {
            const start = new Date(startDate).toISOString();
            const end = new Date(endDate).toISOString();
            
            const requests = [
                this.makeRequest(`?sts=read_power&line=${deviceId}&start_date=${start}&end_date=${end}`, controller.signal),
                this.makeRequest(`?sts=read_volt&line=${deviceId}&start_date=${start}&end_date=${end}`, controller.signal),
                this.makeRequest(`?sts=read_current&line=${deviceId}&start_date=${start}&end_date=${end}`, controller.signal),
                this.makeRequest(`?sts=read_specific&line=${deviceId}&start_date=${start}&end_date=${end}`, controller.signal)
            ];

            const [powerData, voltData, currentData, tableData] = await Promise.all(requests);
            clearTimeout(timeoutId);

            return { powerData, voltData, currentData, tableData };
        } catch (error) {
            clearTimeout(timeoutId);
            throw error;
        }
    }
};

// Chart Management System
const ChartManager = {
    getBaseOptions(type) {
        const baseOptions = {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 750, easing: 'easeInOutQuart' },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        font: { family: 'Inter', size: 12, weight: '500' },
                        usePointStyle: true,
                        padding: 20
                    }
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: 'rgba(0, 0, 0, 0.8)',
                    padding: 12,
                    cornerRadius: 8
                }
            }
        };

        if (type === 'line') {
            baseOptions.scales = {
                x: {
                    type: 'time',
                    time: {
                        unit: 'hour',
                        displayFormats: { hour: 'HH:mm', day: 'MMM DD' }
                    },
                    grid: { display: true, color: 'rgba(0, 0, 0, 0.1)' },
                    ticks: { maxRotation: 45, maxTicksLimit: 10 }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(0, 0, 0, 0.1)' }
                }
            };
            baseOptions.elements = {
                point: { radius: 2, hoverRadius: 6 },
                line: { borderWidth: 2, tension: 0.4 }
            };
        } else if (type === 'bar') {
            baseOptions.scales = {
                x: { grid: { display: false } },
                y: { beginAtZero: true, grid: { color: 'rgba(0, 0, 0, 0.1)' } }
            };
            baseOptions.elements = {
                bar: { borderRadius: 4 }
            };
        } else if (type === 'radar') {
            baseOptions.scales = {
                r: { beginAtZero: true, max: 100, ticks: { stepSize: 20 } }
            };
        } else if (type === 'doughnut') {
            baseOptions.plugins.legend.position = 'right';
            baseOptions.cutout = '60%';
        }

        return baseOptions;
    },

    async initialize() {
        console.log('Initializing charts...');
        
        const chartConfigs = [
            { id: 'overviewChart', type: 'line' },
            { id: 'distributionChart', type: 'doughnut' },
            { id: 'powerChart', type: 'line' },
            { id: 'voltageChart', type: 'line' },
            { id: 'currentChart', type: 'line' },
            { id: 'pfChart', type: 'line' },
            { id: 'heatmapChart', type: 'bar' },
            { id: 'predictiveChart', type: 'line' },
            { id: 'costChart', type: 'bar' },
            { id: 'efficiencyChart', type: 'radar' }
        ];

        for (const config of chartConfigs) {
            try {
                const canvas = document.getElementById(config.id);
                if (canvas) {
                    const ctx = canvas.getContext('2d');
                    
                    if (GlobalState.charts[config.id]) {
                        GlobalState.charts[config.id].destroy();
                    }
                    
                    GlobalState.charts[config.id] = new Chart(ctx, {
                        type: config.type,
                        data: { labels: [], datasets: [] },
                        options: this.getBaseOptions(config.type)
                    });
                    
                    console.log(`Chart ${config.id} initialized`);
                }
            } catch (error) {
                console.error(`Error initializing ${config.id}:`, error);
            }
        }

        this.initializeEmptyCharts();
        console.log('Charts initialization complete');
    },

    initializeEmptyCharts() {
        if (GlobalState.charts.distributionChart) {
            GlobalState.charts.distributionChart.data = {
                labels: ['No Data Available'],
                datasets: [{
                    data: [1],
                    backgroundColor: ['rgba(156, 163, 175, 0.5)'],
                    borderColor: ['rgb(156, 163, 175)'],
                    borderWidth: 1
                }]
            };
            GlobalState.charts.distributionChart.update();
        }

        if (GlobalState.charts.efficiencyChart) {
            GlobalState.charts.efficiencyChart.data = {
                labels: ['Power Quality', 'Load Factor', 'Power Factor', 'Voltage Stability', 'Current Balance', 'Overall'],
                datasets: [{
                    label: 'Performance (%)',
                    data: [0, 0, 0, 0, 0, 0],
                    borderColor: 'rgba(156, 163, 175, 0.8)',
                    backgroundColor: 'rgba(156, 163, 175, 0.2)',
                    pointRadius: 6,
                    borderWidth: 2
                }]
            };
            GlobalState.charts.efficiencyChart.update();
        }
    },

    updateWithRealData(powerData, voltData, currentData) {
        try {
            console.log('Updating charts with API data...');

            // Power Chart
            if (GlobalState.charts.powerChart && powerData.records) {
                const timestamps = powerData.records.results_timestamp.map(ts => new Date(ts));
                GlobalState.charts.powerChart.data = {
                    labels: timestamps,
                    datasets: [{
                        label: 'Power (kWh)',
                        data: powerData.records.results_kwh,
                        borderColor: 'rgb(99, 102, 241)',
                        backgroundColor: 'rgba(99, 102, 241, 0.1)',
                        fill: true,
                        tension: 0.4
                    }]
                };
                GlobalState.charts.powerChart.update();
            }

            // Voltage Chart
            if (GlobalState.charts.voltageChart && voltData.records) {
                const timestamps = voltData.records.results_timestamp.map(ts => new Date(ts));
                GlobalState.charts.voltageChart.data = {
                    labels: timestamps,
                    datasets: [{
                        label: 'Voltage (V)',
                        data: voltData.records.results_volt,
                        borderColor: 'rgb(34, 211, 238)',
                        backgroundColor: 'rgba(34, 211, 238, 0.1)',
                        fill: true,
                        tension: 0.4
                    }]
                };
                GlobalState.charts.voltageChart.update();
            }

            // Current Chart
            if (GlobalState.charts.currentChart && currentData.records) {
                const timestamps = currentData.records.results_timestamp.map(ts => new Date(ts));
                GlobalState.charts.currentChart.data = {
                    labels: timestamps,
                    datasets: [{
                        label: 'Current (A)',
                        data: currentData.records.results_current,
                        borderColor: 'rgb(16, 185, 129)',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        fill: true,
                        tension: 0.4
                    }]
                };
                GlobalState.charts.currentChart.update();
            }

            // Overview Chart (Dual Axis)
            if (GlobalState.charts.overviewChart && powerData.records && voltData.records) {
                const timestamps = powerData.records.results_timestamp.map(ts => new Date(ts));
                
                GlobalState.charts.overviewChart.data = {
                    labels: timestamps,
                    datasets: [
                        {
                            label: 'Power (kWh)',
                            data: powerData.records.results_kwh,
                            borderColor: 'rgb(99, 102, 241)',
                            backgroundColor: 'rgba(99, 102, 241, 0.1)',
                            yAxisID: 'y',
                            fill: true,
                            tension: 0.4
                        },
                        {
                            label: 'Voltage (V)',
                            data: voltData.records.results_volt,
                            borderColor: 'rgb(34, 211, 238)',
                            backgroundColor: 'rgba(34, 211, 238, 0.1)',
                            yAxisID: 'y1',
                            fill: false,
                            tension: 0.4
                        }
                    ]
                };
                
                GlobalState.charts.overviewChart.options.scales.y1 = {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    grid: { drawOnChartArea: false },
                    title: {
                        display: true,
                        text: 'Voltage (V)'
                    }
                };
                
                GlobalState.charts.overviewChart.update();
            }

            // Power Factor Chart
            if (GlobalState.charts.pfChart && GlobalState.currentData.tableData) {
                const records = GlobalState.currentData.tableData.records;
                const timestamps = records.map(r => new Date(r.timestamp));
                const pfValues = records.map(r => Utils.safeParseFloat(r.tot_pf));
                
                GlobalState.charts.pfChart.data = {
                    labels: timestamps,
                    datasets: [{
                        label: 'Power Factor',
                        data: pfValues,
                        borderColor: 'rgb(245, 158, 11)',
                        backgroundColor: 'rgba(245, 158, 11, 0.1)',
                        fill: true,
                        tension: 0.4
                    }]
                };
                GlobalState.charts.pfChart.update();
            }

            console.log('Charts updated successfully');
        } catch (error) {
            console.error('Error updating charts:', error);
        }
    }
};

// Analytics Engine
const AnalyticsEngine = {
    updateHeatmap(powerData) {
        if (!GlobalState.charts.heatmapChart || !powerData.records) return;

        try {
            const hourlyConsumption = new Array(24).fill(0);
            const hourlyCounts = new Array(24).fill(0);

            powerData.records.results_timestamp.forEach((timestamp, index) => {
                const hour = new Date(timestamp).getHours();
                const power = powerData.records.results_kwh[index];
                if (power !== undefined && !isNaN(power)) {
                    hourlyConsumption[hour] += power;
                    hourlyCounts[hour]++;
                }
            });

            const avgHourlyData = hourlyConsumption.map((sum, i) => 
                hourlyCounts[i] > 0 ? Math.round((sum / hourlyCounts[i]) * 100) / 100 : 0
            );

            const maxValue = Math.max(...avgHourlyData, 1);
            
            GlobalState.charts.heatmapChart.data = {
                labels: Array.from({length: 24}, (_, i) => `${String(i).padStart(2, '0')}:00`),
                datasets: [{
                    label: 'Avg Power (kWh)',
                    data: avgHourlyData,
                    backgroundColor: avgHourlyData.map(value => {
                        const intensity = value / maxValue;
                        return `rgba(99, 102, 241, ${0.3 + intensity * 0.7})`;
                    }),
                    borderColor: 'rgb(99, 102, 241)',
                    borderWidth: 1
                }]
            };
            GlobalState.charts.heatmapChart.update();
        } catch (error) {
            console.error('Error updating heatmap:', error);
        }
    },

    updateCostAnalysis(powerData, tableData) {
        if (!GlobalState.charts.costChart || !tableData.records) return;

        try {
            const rate = Config.INDONESIAN_RATES.RESIDENTIAL_450VA;
            const dailyCosts = {};
            
            tableData.records.forEach(record => {
                const date = new Date(record.timestamp).toDateString();
                const energy = Utils.safeParseFloat(record.p_acc) / 1000;
                
                if (!dailyCosts[date]) {
                    dailyCosts[date] = { energy: 0, cost: 0 };
                }
                
                dailyCosts[date].energy += energy;
                dailyCosts[date].cost += energy * rate;
            });

            const sortedDates = Object.keys(dailyCosts).sort((a, b) => new Date(a) - new Date(b));
            const costs = sortedDates.map(date => Math.round(dailyCosts[date].cost));
            const consumption = sortedDates.map(date => Math.round(dailyCosts[date].energy * 100) / 100);

            GlobalState.charts.costChart.data = {
                labels: sortedDates.map(date => new Date(date).toLocaleDateString('id-ID', { month: 'short', day: 'numeric' })),
                datasets: [
                    {
                        label: 'Daily Cost (IDR)',
                        data: costs,
                        backgroundColor: 'rgba(245, 158, 11, 0.8)',
                        borderColor: 'rgb(245, 158, 11)',
                        borderWidth: 1,
                        yAxisID: 'y'
                    },
                    {
                        label: 'Consumption (kWh)',
                        type: 'line',
                        data: consumption,
                        borderColor: 'rgb(34, 211, 238)',
                        backgroundColor: 'rgba(34, 211, 238, 0.1)',
                        borderWidth: 2,
                        tension: 0.4,
                        yAxisID: 'y1'
                    }
                ]
            };

            GlobalState.charts.costChart.options.scales.y1 = {
                type: 'linear',
                display: true,
                position: 'right',
                grid: { drawOnChartArea: false },
                title: { display: true, text: 'Consumption (kWh)' }
            };

            GlobalState.charts.costChart.update();
        } catch (error) {
            console.error('Error updating cost analysis:', error);
        }
    },

    updateEfficiencyMetrics(powerData, voltData, currentData, tableData) {
        if (!GlobalState.charts.efficiencyChart || !tableData.records) return;

        try {
            const records = tableData.records;
            
            const voltageStability = this.calculateVoltageStability(records);
            const loadFactor = this.calculateLoadFactor(powerData.records);
            const powerFactorAvg = records.reduce((sum, r) => sum + Utils.safeParseFloat(r.tot_pf), 0) / records.length;
            const harmonic = this.calculateHarmonicDistortion(records);
            const efficiency = this.calculateOverallEfficiency(records);
            const reliability = this.calculateSystemReliability(records);

            GlobalState.charts.efficiencyChart.data = {
                labels: ['Voltage Stability', 'Load Factor', 'Power Factor', 'Power Quality', 'System Efficiency', 'Reliability'],
                datasets: [{
                    label: 'Performance (%)',
                    data: [
                        Math.round(voltageStability * 100),
                        Math.round(loadFactor * 100),
                        Math.round(powerFactorAvg * 100),
                        Math.round(harmonic * 100),
                        Math.round(efficiency * 100),
                        Math.round(reliability * 100)
                    ],
                    borderColor: 'rgba(99, 102, 241, 0.8)',
                    backgroundColor: 'rgba(99, 102, 241, 0.2)',
                    pointBackgroundColor: 'rgba(99, 102, 241, 1)',
                    pointBorderColor: '#fff',
                    pointRadius: 6,
                    borderWidth: 2
                }]
            };
            GlobalState.charts.efficiencyChart.update();
        } catch (error) {
            console.error('Error updating efficiency metrics:', error);
        }
    },

    calculateVoltageStability(records) {
        const voltages = records.map(r => Utils.safeParseFloat(r.v_avg));
        const avgVoltage = voltages.reduce((sum, v) => sum + v, 0) / voltages.length;
        const variance = voltages.reduce((sum, v) => sum + Math.pow(v - avgVoltage, 2), 0) / voltages.length;
        const stdDev = Math.sqrt(variance);
        const cv = stdDev / avgVoltage;
        return Math.max(0, 1 - (cv * 10));
    },

    calculateLoadFactor(powerRecords) {
        if (!powerRecords || !powerRecords.results_kwh || powerRecords.results_kwh.length === 0) return 0;
        const loads = powerRecords.results_kwh;
        const avgLoad = loads.reduce((sum, load) => sum + load, 0) / loads.length;
        const maxLoad = Math.max(...loads);
        return maxLoad > 0 ? avgLoad / maxLoad : 0;
    },

    calculateHarmonicDistortion(records) {
        const powerFactors = records.map(r => Utils.safeParseFloat(r.tot_pf));
        const avgPowerFactor = powerFactors.reduce((sum, pf) => sum + pf, 0) / powerFactors.length;
        return Math.min(1.0, avgPowerFactor + 0.1);
    },

    calculateOverallEfficiency(records) {
        const voltageEfficiency = this.calculateVoltageStability(records);
        const avgPowerFactor = records.reduce((sum, r) => sum + Utils.safeParseFloat(r.tot_pf), 0) / records.length;
        return (voltageEfficiency + avgPowerFactor) / 2;
    },

    calculateSystemReliability(records) {
        const normalOperationCount = records.filter(record => {
            const voltage = Utils.safeParseFloat(record.v_avg);
            const powerFactor = Utils.safeParseFloat(record.tot_pf);
            const frequency = Utils.safeParseFloat(record.freq);
            
            const isVoltageOk = Math.abs(voltage - IEEEStandards.VOLTAGE_NOMINAL) / IEEEStandards.VOLTAGE_NOMINAL <= IEEEStandards.VOLTAGE_WARNING_TOLERANCE;
            const isFrequencyOk = Math.abs(frequency - IEEEStandards.FREQUENCY_NOMINAL) / IEEEStandards.FREQUENCY_NOMINAL <= IEEEStandards.FREQUENCY_TOLERANCE;
            const isPfOk = powerFactor >= IEEEStandards.POWER_FACTOR_MINIMUM;

            return isVoltageOk && isFrequencyOk && isPfOk;
        }).length;

        return records.length > 0 ? normalOperationCount / records.length : 0;
    },

    generatePredictions(powerData) {
        if (!GlobalState.charts.predictiveChart || !powerData.records || powerData.records.results_kwh.length < 2) return;

        try {
            const historicalData = powerData.records.results_kwh;
            const timestamps = powerData.records.results_timestamp.map(ts => new Date(ts));
            const lastTimestamp = timestamps[timestamps.length - 1];

            const n = historicalData.length;
            let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
            for (let i = 0; i < n; i++) {
                sumX += i;
                sumY += historicalData[i];
                sumXY += i * historicalData[i];
                sumX2 += i * i;
            }

            const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
            const intercept = (sumY - slope * sumX) / n;

            const futureTimestamps = [];
            const predictions = [];
            const interval = timestamps[1] - timestamps[0];

            for (let i = 1; i <= 24; i++) {
                const futureIndex = n + i - 1;
                const prediction = slope * futureIndex + intercept;
                predictions.push(Math.max(0, prediction));
                futureTimestamps.push(new Date(lastTimestamp.getTime() + i * interval));
            }

            GlobalState.charts.predictiveChart.data = {
                labels: [...timestamps, ...futureTimestamps],
                datasets: [
                    {
                        label: 'Historical (kWh)',
                        data: historicalData,
                        borderColor: 'rgb(99, 102, 241)',
                        backgroundColor: 'rgba(99, 102, 241, 0.1)',
                        fill: true,
                        tension: 0.4
                    },
                    {
                        label: 'Predicted (kWh)',
                        data: [...new Array(n).fill(null), ...predictions],
                        borderColor: 'rgb(239, 68, 68)',
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        borderDash: [5, 5],
                        fill: false,
                        tension: 0.4
                    }
                ]
            };
            GlobalState.charts.predictiveChart.update();
        } catch (error) {
            console.error('Error generating predictions:', error);
        }
    }
};

// Data Manager
const DataManager = {
    processAllData(data) {
        GlobalState.currentData = data;
        const { powerData, voltData, currentData, tableData } = data;
        
        this.updateKPIs(powerData, voltData, currentData, tableData);
        this.processTableData(tableData);
        
        ChartManager.updateWithRealData(powerData, voltData, currentData);
        AnalyticsEngine.updateHeatmap(powerData);
        AnalyticsEngine.updateCostAnalysis(powerData, tableData);
        AnalyticsEngine.updateEfficiencyMetrics(powerData, voltData, currentData, tableData);
        AnalyticsEngine.generatePredictions(powerData);
    },

    updateKPIs(powerData, voltData, currentData, tableData) {
        const powerValues = powerData.records.results_kwh.map(v => Utils.safeParseFloat(v));
        const voltageValues = voltData.records.results_volt.map(v => Utils.safeParseFloat(v));
        const currentValues = currentData.records.results_current.map(v => Utils.safeParseFloat(v));
        const pfValues = tableData.records.map(r => Utils.safeParseFloat(r.tot_pf));

        const totalPower = powerValues.reduce((sum, val) => sum + val, 0);
        const avgVoltage = voltageValues.reduce((sum, val) => sum + val, 0) / voltageValues.length;
        const avgCurrent = currentValues.reduce((sum, val) => sum + val, 0) / currentValues.length;
        const avgPf = pfValues.reduce((sum, val) => sum + val, 0) / pfValues.length;

        Utils.safeElementUpdate('totalPower', `${Utils.formatNumber(totalPower)} kWh`);
        Utils.safeElementUpdate('avgVoltage', `${Utils.formatNumber(avgVoltage)} V`);
        Utils.safeElementUpdate('avgCurrent', `${Utils.formatNumber(avgCurrent)} A`);
        Utils.safeElementUpdate('powerFactor', Utils.formatNumber(avgPf));

        this.updateChangeIndicator('totalPowerChange', powerValues);
        this.updateChangeIndicator('avgVoltageChange', voltageValues);
        this.updateChangeIndicator('avgCurrentChange', currentValues);
        this.updateChangeIndicator('powerFactorChange', pfValues);
    },

    updateChangeIndicator(elementId, data) {
        if (data.length < 2) return;
        const firstHalfAvg = data.slice(0, Math.floor(data.length / 2)).reduce((a, b) => a + b, 0) / Math.floor(data.length / 2);
        const secondHalfAvg = data.slice(Math.floor(data.length / 2)).reduce((a, b) => a + b, 0) / Math.ceil(data.length / 2);
        const change = ((secondHalfAvg - firstHalfAvg) / firstHalfAvg) * 100;

        const element = document.getElementById(elementId);
        if (element) {
            element.classList.remove('up', 'down');
            const icon = element.querySelector('i');
            const span = element.querySelector('span');
            
            if (change > 1) {
                element.classList.add('up');
                icon.className = 'fas fa-arrow-up';
                span.textContent = `${Utils.formatNumber(change)}% increase`;
            } else if (change < -1) {
                element.classList.add('down');
                icon.className = 'fas fa-arrow-down';
                span.textContent = `${Utils.formatNumber(Math.abs(change))}% decrease`;
            } else {
                icon.className = 'fas fa-minus';
                span.textContent = `Stable`;
            }
        }
    },

    processTableData(tableData) {
        const deviceSelect = document.getElementById('deviceSelect');
        const selectedDeviceName = deviceSelect.options[deviceSelect.selectedIndex].text;
        
        GlobalState.originalTableData = tableData.records.map(record => ({
            timestamp: new Date(record.timestamp),
            deviceId: record.id_device,
            deviceName: selectedDeviceName,
            voltage: Utils.safeParseFloat(record.v_avg),
            current: Utils.safeParseFloat(record.i_avg),
            power: Utils.safeParseFloat(record.p_tot) / 1000,
            energy: Utils.safeParseFloat(record.p_acc) / 1000,
            powerFactor: Utils.safeParseFloat(record.tot_pf),
            frequency: Utils.safeParseFloat(record.freq),
            status: this.getRecordStatus(record)
        }));
        
        GlobalState.filteredTableData = [...GlobalState.originalTableData];
        GlobalState.currentPage = 1;
        this.renderTable();
    },

    getRecordStatus(record) {
        const voltage = Utils.safeParseFloat(record.v_avg);
        const current = Utils.safeParseFloat(record.i_avg);
        const pf = Utils.safeParseFloat(record.tot_pf);

        const voltageLowerCritical = IEEEStandards.VOLTAGE_NOMINAL * (1 - IEEEStandards.VOLTAGE_CRITICAL_TOLERANCE);
        const voltageUpperCritical = IEEEStandards.VOLTAGE_NOMINAL * (1 + IEEEStandards.VOLTAGE_CRITICAL_TOLERANCE);
        const voltageLowerWarning = IEEEStandards.VOLTAGE_NOMINAL * (1 - IEEEStandards.VOLTAGE_WARNING_TOLERANCE);
        const voltageUpperWarning = IEEEStandards.VOLTAGE_NOMINAL * (1 + IEEEStandards.VOLTAGE_WARNING_TOLERANCE);

        if (voltage < voltageLowerCritical || voltage > voltageUpperCritical || current > IEEEStandards.CURRENT_CRITICAL_THRESHOLD) {
            return 'critical';
        }
        if (voltage < voltageLowerWarning || voltage > voltageUpperWarning || current > IEEEStandards.CURRENT_HIGH_THRESHOLD || pf < IEEEStandards.POWER_FACTOR_MINIMUM) {
            return 'warning';
        }
        return 'normal';
    },

    renderTable() {
        const tableBody = document.getElementById('tableBody');
        tableBody.innerHTML = '';
        
        if (GlobalState.filteredTableData.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="10" class="no-data"><i class="fas fa-info-circle"></i><span>No matching records found.</span></td></tr>`;
            return;
        }

        const startIndex = (GlobalState.currentPage - 1) * GlobalState.entriesPerPage;
        const endIndex = startIndex + GlobalState.entriesPerPage;
        const pageData = GlobalState.filteredTableData.slice(startIndex, endIndex);

        pageData.forEach(row => {
            const tr = document.createElement('tr');
            tr.className = `table-row-${row.status}`;
            tr.innerHTML = `
                <td>${Utils.formatDateTime(row.timestamp)}</td>
                <td><span class="device-badge">${row.deviceId}</span></td>
                <td>${row.deviceName}</td>
                <td>${Utils.formatNumber(row.voltage)}<span class="unit">V</span></td>
                <td>${Utils.formatNumber(row.current, 3)}<span class="unit">A</span></td>
                <td>${Utils.formatNumber(row.power, 3)}<span class="unit">kW</span></td>
                <td>${Utils.formatNumber(row.energy, 3)}<span class="unit">kWh</span></td>
                <td>${Utils.formatNumber(row.powerFactor, 3)}</td>
                <td>${Utils.formatNumber(row.frequency)}<span class="unit">Hz</span></td>
                <td><span class="status-badge status-${row.status}">${row.status.charAt(0).toUpperCase() + row.status.slice(1)}</span></td>
            `;
            tableBody.appendChild(tr);
        });
        
        this.updatePaginationControls();
        this.updateDataSummary();
    },

    updatePaginationControls() {
        const paginationControls = document.getElementById('paginationControls');
        paginationControls.innerHTML = '';
        const totalPages = Math.ceil(GlobalState.filteredTableData.length / GlobalState.entriesPerPage);

        if (totalPages <= 1) return;

        const createButton = (text, page, isDisabled = false, isActive = false) => {
            const button = document.createElement('button');
            button.innerHTML = text;
            button.disabled = isDisabled;
            if (isActive) button.classList.add('active');
            button.onclick = () => {
                GlobalState.currentPage = page;
                DataManager.renderTable();
            };
            return button;
        };
        
        paginationControls.appendChild(createButton('<i class="fas fa-angle-double-left"></i>', 1, GlobalState.currentPage === 1));
        paginationControls.appendChild(createButton('<i class="fas fa-angle-left"></i>', GlobalState.currentPage - 1, GlobalState.currentPage === 1));

        for (let i = 1; i <= totalPages; i++) {
            if (i === 1 || i === totalPages || (i >= GlobalState.currentPage - 1 && i <= GlobalState.currentPage + 1)) {
                paginationControls.appendChild(createButton(i, i, false, i === GlobalState.currentPage));
            } else if (i === GlobalState.currentPage - 2 || i === GlobalState.currentPage + 2) {
                const span = document.createElement('span');
                span.textContent = '...';
                paginationControls.appendChild(span);
            }
        }

        paginationControls.appendChild(createButton('<i class="fas fa-angle-right"></i>', GlobalState.currentPage + 1, GlobalState.currentPage === totalPages));
        paginationControls.appendChild(createButton('<i class="fas fa-angle-double-right"></i>', totalPages, GlobalState.currentPage === totalPages));
    },
    
    updateDataSummary() {
        const summaryContainer = document.getElementById('dataSummary');
        const start = (GlobalState.currentPage - 1) * GlobalState.entriesPerPage + 1;
        const end = Math.min(start + GlobalState.entriesPerPage - 1, GlobalState.filteredTableData.length);
        const total = GlobalState.filteredTableData.length;
        
        if (total === 0) {
            summaryContainer.innerHTML = '';
            return;
        }

        summaryContainer.innerHTML = `
            <div class="data-summary">
                <span><i class="fas fa-list-ol"></i> Showing ${start} to ${end} of ${total} entries</span>
            </div>
        `;
    },

    filterAndSortTable() {
        const searchTerm = document.getElementById('searchFilter').value.toLowerCase();
        const statusFilter = document.getElementById('statusFilter').value;

        let data = [...GlobalState.originalTableData];

        if (searchTerm) {
            data = data.filter(row => 
                row.deviceId.toLowerCase().includes(searchTerm) ||
                row.deviceName.toLowerCase().includes(searchTerm)
            );
        }

        if (statusFilter) {
            data = data.filter(row => row.status === statusFilter);
        }
        
        GlobalState.filteredTableData = data;
        GlobalState.currentPage = 1;
        this.renderTable();
    }
};

// UI Manager
const UIManager = {
    setLoading(isLoading) {
        const overlay = document.getElementById('loadingOverlay');
        if (isLoading) {
            overlay.classList.add('active');
        } else {
            overlay.classList.remove('active');
        }
    },

    populateDeviceSelect(devices) {
        const select = document.getElementById('deviceSelect');
        select.innerHTML = '<option value="">-- Select a Device --</option>';
        devices.forEach(device => {
            const option = document.createElement('option');
            option.value = device.id_device;
            option.textContent = device.nama_device;
            select.appendChild(option);
        });
    },

    toggleTheme() {
        document.body.classList.toggle('dark');
        const isDark = document.body.classList.contains('dark');
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
        document.getElementById('themeIcon').className = isDark ? 'fas fa-sun' : 'fas fa-moon';
    },
    
    showTab(tabId) {
        document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
        document.getElementById(tabId).classList.add('active');

        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelector(`[data-tab="${tabId}"]`).classList.add('active');
    }
};

// Notification Manager
const NotificationManager = {
    show(type, title, message) {
        const container = document.getElementById('alertsContainer');
        const alertDiv = document.createElement('div');
        alertDiv.className = `alert alert-${type}`;
        
        const icons = {
            success: 'fa-check-circle',
            warning: 'fa-exclamation-triangle',
            danger: 'fa-times-circle',
            info: 'fa-info-circle'
        };

        alertDiv.innerHTML = `
            <div class="alert-icon">
                <i class="fas ${icons[type]}"></i>
            </div>
            <div class="alert-content">
                <h4>${title}</h4>
                <p>${message}</p>
            </div>
        `;
        
        container.appendChild(alertDiv);

        setTimeout(() => {
            alertDiv.style.animation = 'slideOutRight 0.5s forwards';
            alertDiv.addEventListener('animationend', () => alertDiv.remove());
        }, Config.NOTIFICATION_DURATION);
    }
};

// Main Application Functions
async function fetchData() {
    const deviceId = document.getElementById('deviceSelect').value;
    const startDate = document.getElementById('startDate').value;
    const endDate = document.getElementById('endDate').value;

    if (!deviceId) {
        NotificationManager.show('warning', 'Input Required', 'Please select a device first.');
        return;
    }

    if (!startDate || !endDate) {
        NotificationManager.show('warning', 'Date Required', 'Please select start and end dates.');
        return;
    }

    try {
        UIManager.setLoading(true);
        NotificationManager.show('info', 'Loading Data', `Fetching data for device ${deviceId}...`);
        
        const data = await APIInterface.fetchPowerData(deviceId, startDate, endDate);
        DataManager.processAllData(data);
        
        NotificationManager.show('success', 'Data Loaded', 'Successfully updated dashboard.');
        GlobalState.lastSuccessfulFetch = Date.now();
        GlobalState.connectionStatus = 'connected';
    } catch (error) {
        console.error('Error fetching data:', error);
        NotificationManager.show('danger', 'Fetch Error', `Failed: ${error.message}`);
        GlobalState.connectionStatus = 'disconnected';
    } finally {
        UIManager.setLoading(false);
    }
}

function toggleAutoUpdate() {
    const button = document.getElementById('autoUpdateBtn');
    
    if (GlobalState.isAutoUpdating) {
        clearInterval(GlobalState.autoUpdateInterval);
        GlobalState.isAutoUpdating = false;
        button.classList.remove('btn-danger');
        button.classList.add('btn-success');
        button.innerHTML = `<i class="fas fa-play"></i> Auto Update`;
        NotificationManager.show('info', 'Auto Update', 'Live updates paused.');
    } else {
        const interval = parseInt(document.getElementById('updateInterval').value, 10) * 1000;
        if (isNaN(interval) || interval < 5000) {
            NotificationManager.show('warning', 'Invalid Interval', 'Minimum 5 seconds.');
            return;
        }
        
        GlobalState.autoUpdateInterval = setInterval(fetchData, interval);
        GlobalState.isAutoUpdating = true;
        button.classList.remove('btn-success');
        button.classList.add('btn-danger');
        button.innerHTML = `<i class="fas fa-pause"></i> Stop Update`;
        NotificationManager.show('success', 'Auto Update', `Enabled every ${interval/1000}s.`);
        fetchData();
    }
}

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    // Set default dates
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    document.getElementById('endDate').valueAsDate = today;
    document.getElementById('startDate').valueAsDate = yesterday;

    // Check theme preference
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark');
        document.getElementById('themeIcon').className = 'fas fa-sun';
    }

    UIManager.setLoading(true);

    // Initialize charts and load devices
    ChartManager.initialize().then(() => {
        APIInterface.loadDevices()
            .then(devices => {
                UIManager.populateDeviceSelect(devices);
                NotificationManager.show('success', 'Ready', 'Device list loaded successfully.');
            })
            .catch(error => {
                console.error('Failed to load devices:', error);
                NotificationManager.show('danger', 'API Error', 'Could not load device list.');
            })
            .finally(() => {
                UIManager.setLoading(false);
            });
    });

    // Event Listeners
    document.getElementById('loadDataBtn').addEventListener('click', fetchData);
    document.getElementById('refreshBtn').addEventListener('click', fetchData);
    document.getElementById('autoUpdateBtn').addEventListener('click', toggleAutoUpdate);
    document.getElementById('themeToggleBtn').addEventListener('click', UIManager.toggleTheme);
    
    document.getElementById('searchFilter').addEventListener('input', Utils.debounce(() => {
        DataManager.filterAndSortTable();
    }, 300));
    
    document.getElementById('statusFilter').addEventListener('change', () => {
        DataManager.filterAndSortTable();
    });
    
    document.getElementById('entriesPerPage').addEventListener('change', (e) => {
        GlobalState.entriesPerPage = parseInt(e.target.value, 10);
        DataManager.renderTable();
    });

    // Tab Navigation
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.getAttribute('data-tab');
            UIManager.showTab(tabId);
        });
    });

    // Connection Status Checker
    setInterval(() => {
        if (Date.now() - GlobalState.lastSuccessfulFetch > Config.CONNECTION_CHECK_INTERVAL) {
            if (GlobalState.connectionStatus !== 'disconnected') {
                GlobalState.connectionStatus = 'disconnected';
                NotificationManager.show('danger', 'Connection Lost', 'No recent data from server.');
            }
        } else {
            if (GlobalState.connectionStatus !== 'connected') {
                GlobalState.connectionStatus = 'connected';
                NotificationManager.show('success', 'Connection Restored', 'Reconnected to server.');
            }
        }
    }, Config.CONNECTION_CHECK_INTERVAL);
});